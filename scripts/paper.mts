// Paper-trading worker: fills resting limit orders every 10 s and runs strategy bots on each newly
// closed bar every minute. Run as its own process: `npm run paper`.
import { db } from "../lib/server/db.ts";
import { open } from "../lib/server/crypto.ts";
import { matchOpenOrders, placeOrder, paperQuote } from "../lib/server/paper.ts";
import { userPlans } from "../lib/billing/server.ts";
import { getSeries } from "../lib/market/registry.ts";
import { compile, run, ScriptError } from "../lib/script/lang.ts";
import { RULES } from "../lib/backtest/engine.ts";
import { TF_SECONDS, type Timeframe, type Candle } from "../lib/market/types.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runBots() {
  const bots = (await db.query(`SELECT b.id,b.account_id,b.script_id,b.listing_id,b.symbol,b.tf,b.inputs,b.size::float8 AS size,b.last_bar, s.payload, l.code AS lcode, l.hidden AS lhidden, a.user_id
    FROM paper_bots b JOIN paper_accounts a ON a.id=b.account_id LEFT JOIN scripts s ON s.id=b.script_id LEFT JOIN listings l ON l.id=b.listing_id WHERE b.active AND (s.id IS NOT NULL OR l.id IS NOT NULL) ORDER BY b.id`)).rows;
  const plans = await userPlans([...new Set(bots.map((b) => Number(b.user_id)))]); const running = new Map<number, number>();
  const series = new Map<string, Candle[]>();
  for (const b of bots) {
    const setErr = (m: string | null) => db.query("UPDATE paper_bots SET last_error=$2 WHERE id=$1", [b.id, m]);
    try {
      const owner = Number(b.user_id); const n = (running.get(owner) ?? 0) + 1; running.set(owner, n);
      if (n > plans.get(owner)!.limits.bots) { await setErr("اشتراک فعلی شما این ربات را پوشش نمی‌دهد؛ با تمدید دوباره کار می‌کند"); continue; }
      const tf = b.tf as Timeframe; const key = `${b.symbol}:${tf}`;
      if (!series.has(key)) series.set(key, (await getSeries(b.symbol, tf, 500)).candles);
      const now = Date.now() / 1000; const closed = series.get(key)!.filter((c) => c.t + TF_SECONDS[tf] <= now);
      if (closed.length < 2) continue;
      const last = closed[closed.length - 1];
      if (b.last_bar != null && Number(b.last_bar) >= last.t) continue;
      if (b.listing_id && b.lhidden) { await setErr("اسکریپت بازارچه از دسترس خارج شده است"); continue; }
      const doc = b.listing_id ? open<{ code: string }>(b.lcode, `ls:${b.listing_id}`) : open<{ code: string }>(b.payload, `sc:${b.script_id}`); const prog = compile(doc.code);
      const others: Record<string, Candle[]> = {};
      for (const s of prog.securities) others[s] = (await getSeries(s, tf, 500).catch(() => getSeries(s, "1D", 500))).candles;
      const r = run(prog, closed, { inputs: b.inputs, maxSteps: 5_000_000, others });
      const sig = r.signals.filter((s) => s.bar === closed.length - 1).at(-1);
      await db.query("UPDATE paper_bots SET last_bar=$2 WHERE id=$1", [b.id, last.t]);
      if (!sig) { await setErr(null); continue; }
      const pos = Number((await db.query("SELECT coalesce((SELECT qty FROM paper_positions WHERE account_id=$1 AND symbol=$2),0) AS q", [b.account_id, b.symbol])).rows[0].q);
      let res;
      if (sig.kind === "buy" && pos <= 0) {
        const q = await paperQuote(b.symbol); const cash = Number((await db.query("SELECT cash FROM paper_accounts WHERE id=$1", [b.account_id])).rows[0].cash);
        const rr = RULES[q.market]; const raw = (cash * b.size) / (q.price * (1 + rr.slippage) * (1 + rr.buyFee));
        const qty = rr.wholeUnits ? Math.floor(raw) : Math.floor(raw * 1e6) / 1e6;
        res = qty > 0 ? await placeOrder(b.account_id, b.symbol, { side: "buy", type: "market", qty }, { source: `bot:${b.id}` }) : { ok: false as const, reason: "موجودی برای خرید کافی نیست" };
      } else if ((sig.kind === "sell" || sig.kind === "exit") && pos > 0) {
        res = await placeOrder(b.account_id, b.symbol, { side: "sell", type: "market", qty: pos }, { source: `bot:${b.id}` });
      }
      await setErr(res && !res.ok ? res.reason : null);
    } catch (e) { await setErr(e instanceof ScriptError ? `${e.where}: ${e.message}` : (e as Error).message.slice(0, 200)); }
  }
}

if (process.argv[1]?.includes("paper")) {
  const once = process.argv.includes("--once"); let lastBots = 0;
  do {
    try { const n = await matchOpenOrders(); if (n) console.log(new Date().toISOString(), `filled ${n}`); } catch (e) { console.error("paper match", (e as Error).message); }
    if (Date.now() - lastBots > 60_000 || once) { lastBots = Date.now(); try { await runBots(); } catch (e) { console.error("paper bots", (e as Error).message); } }
    if (!once) await sleep(10_000);
  } while (!once);
  await db.end(); process.exit(0);
}
