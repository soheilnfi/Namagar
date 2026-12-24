// One-off: fills the permanent board archive (tse_daily) with past days from the exchange's per-symbol history,
// so breadth, sector rotation and the historical screener do not start empty. Never overwrites a day the collector
// wrote itself. Needs an Iranian IP like every tsetmc call; about two requests per stock, throttled.
//   npm run tse-backfill -- --days 500            every stock on today's board
//   npm run tse-backfill -- --only 46348559193224090
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../lib/server/db.ts";
import { watch } from "../lib/tse/server.ts";
import { backfillRows, saveDaily } from "../lib/tse/archive.ts";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const days = Math.max(1, Math.min(2000, Number(arg("--days") ?? 500))); const only = arg("--only");
const SAMPLE = process.env.TSE_SAMPLE === "1" && process.env.NODE_ENV !== "production";
const BASE = process.env.TSETMC_API || "https://cdn.tsetmc.com";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function get<T>(url: string, sample: string): Promise<T> {
  if (SAMPLE) return JSON.parse(await readFile(path.join(process.cwd(), "data/tse-sample", sample), "utf8"));
  for (let k = 0; ; k++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(20000), cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (Namagar)" } }); if (!r.ok) throw new Error(`upstream ${r.status}`); return (await r.json()) as T; }
    catch (e) { if (k >= 2) throw e; await sleep(2000 * (k + 1)); }
  }
}

const snap = await watch();
// recorded data holds one stock's history: every other symbol would get that same history under its own name
const stocks = snap.rows.filter((r) => r.kind === "stock" && (only ? r.insCode === only : !SAMPLE || r.insCode === "46348559193224090"));
console.log(`backfill: ${stocks.length} stocks, ${days} days each`);
let done = 0, written = 0, failed = 0;
for (const s of stocks) {
  try {
    const [d, c] = await Promise.all([
      get<{ closingPriceDaily: never[] }>(`${BASE}/api/ClosingPrice/GetClosingPriceDailyList/${s.insCode}/${days}`, `daily-${s.insCode}.json`),
      get<{ clientType: never[] }>(`${BASE}/api/ClientType/GetClientTypeHistory/${s.insCode}`, `clienttype-history-${s.insCode}.json`).catch(() => ({ clientType: [] })),
    ]);
    const rows = backfillRows({ insCode: s.insCode, symbol: s.symbol, sector: s.sector, shares: s.shares }, (d.closingPriceDaily ?? []).slice(0, days), c.clientType ?? []);
    written += await saveDaily(rows, "", "backfill");
  } catch (e) { failed++; console.error(s.symbol, (e as Error).message); }
  if (++done % 25 === 0) console.log(`${done}/${stocks.length} stocks, ${written} rows`);
  if (!SAMPLE) await sleep(400);
}
console.log(`done: ${written} new rows, ${failed} stocks failed`);
await db.end(); process.exit(0);
