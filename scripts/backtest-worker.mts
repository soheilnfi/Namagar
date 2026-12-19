// Backtest queue worker (spec §7): separate from the web server so heavy jobs never slow charts or alerts.
// Claims jobs with SKIP LOCKED, fetches data here, then runs the user's script in a worker thread with a
// heap cap and a wall-clock timeout. Run as its own process: `npm run backtest-worker`.
import { Worker } from "node:worker_threads";
import { db } from "../lib/server/db.ts";
import { beat } from "../lib/server/health.ts";
import { seal, open } from "../lib/server/crypto.ts";
import { getSeries } from "../lib/market/registry.ts";
import { compile } from "../lib/script/lang.ts";
import type { Candle } from "../lib/market/types.ts";

const CONCURRENCY = Number(process.env.BACKTEST_CONCURRENCY || 2);
const TIMEOUT_MS = Number(process.env.BACKTEST_TIMEOUT_MS || 60_000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const here = import.meta.url;
const runnerUrl = new URL(here.endsWith(".mjs") ? "./backtest-runner.mjs" : "./backtest-runner.mts", here);

function runInThread(workerData: unknown): Promise<{ ok: boolean; result?: unknown; error?: string }> {
  return new Promise((resolve) => {
    const w = new Worker(runnerUrl, {
      workerData, execArgv: runnerUrl.pathname.endsWith(".mts") ? ["--import", "tsx"] : [],
      resourceLimits: { maxOldGenerationSizeMb: 256, maxYoungGenerationSizeMb: 32, stackSizeMb: 4 }, env: {},
    });
    const timer = setTimeout(() => { w.terminate(); resolve({ ok: false, error: "زمان اجرای بک‌تست تمام شد (حداکثر " + TIMEOUT_MS / 1000 + " ثانیه)" }); }, TIMEOUT_MS);
    w.once("message", (m) => { clearTimeout(timer); w.terminate(); resolve(m); });
    w.once("error", (e) => { clearTimeout(timer); resolve({ ok: false, error: /memory/i.test(e.message) ? "بک‌تست از سقف حافظه گذشت" : "اجرای بک‌تست شکست خورد" }); });
    w.once("exit", (code) => { clearTimeout(timer); if (code) resolve({ ok: false, error: "اجرای بک‌تست متوقف شد" }); });
  });
}

type Req = { code: string; symbol: string; tf: string; bars: number; market: string; mode: string; symbols?: string[]; limits: { maxCombos: number; maxSteps: number } };
async function job(id: string, payload: Buffer) {
  const req = open<Req>(payload, `bt:${id}`);
  try {
    const prog = compile(req.code);
    const tf = req.tf as never;
    const candles: Record<string, Candle[]> = {};
    for (const s of req.mode === "portfolio" ? req.symbols ?? [] : [req.symbol]) candles[s] = (await getSeries(s, tf, req.bars)).candles;
    if (req.mode === "portfolio" && !candles[req.symbol]) candles[req.symbol] = (await getSeries(req.symbol, tf, req.bars)).candles;
    const others: Record<string, Candle[]> = {};
    for (const s of prog.securities) others[s] = (await getSeries(s, tf, req.bars).catch(() => getSeries(s, "1D", req.bars))).candles;
    const usd = req.market === "tse" || req.market === "irt" ? (await getSeries("USDIRT", "1D", 5000).catch(() => null))?.candles : undefined;
    const r = await runInThread({ req, data: { candles, others, usd }, limits: req.limits });
    if (r.ok) await db.query("UPDATE backtest_jobs SET status='done', result=$2, finished_at=now() WHERE id=$1", [id, seal(r.result, `btr:${id}`)]);
    else await db.query("UPDATE backtest_jobs SET status='error', error=$2, finished_at=now() WHERE id=$1", [id, r.error]);
  } catch (e) {
    await db.query("UPDATE backtest_jobs SET status='error', error=$2, finished_at=now() WHERE id=$1", [id, ((e as Error).message || "خطا").slice(0, 300)]);
  }
}

let running = 0, lastClean = 0;
async function tick() {
  if (Date.now() - lastClean > 3600_000) {
    lastClean = Date.now();
    await db.query("UPDATE backtest_jobs SET status='error', error='کار نیمه‌تمام ماند', finished_at=now() WHERE status='running' AND started_at < now() - interval '10 minutes'");
    await db.query("DELETE FROM backtest_jobs WHERE created_at < now() - interval '7 days'");
  }
  while (running < CONCURRENCY) {
    const r = await db.query(`UPDATE backtest_jobs SET status='running', started_at=now() WHERE id = (
      SELECT id FROM backtest_jobs WHERE status='queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id, payload`);
    const j = r.rows[0]; if (!j) return;
    running++; job(j.id, j.payload).finally(() => running--);
  }
}

const once = process.argv.includes("--once");
do {
  try { await tick(); await beat("backtest-worker", true, null, 5); } catch (e) { console.error(new Date().toISOString(), "backtest tick", (e as Error).message); await beat("backtest-worker", false, (e as Error).message, 5); }
  await sleep(once ? 0 : 1000);
} while (!once);
while (running) await sleep(200);
await db.end(); process.exit(0);
