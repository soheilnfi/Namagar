// Crypto derivatives collector. Two things here cannot be fetched later, so they are kept as they happen:
//  - liquidations, which the exchange only publishes as a live stream (summed into 5-minute buckets per symbol);
//  - open interest, funding and long/short ratios of our own symbols, every 5 minutes (the exchange keeps 30 days).
// Run as its own process: `npm run crypto-collect`. Needs a network that reaches the futures API.
import { db } from "../lib/server/db.ts";
import { beat } from "../lib/server/health.ts";
import { syncInstruments } from "../lib/market/instrumentsServer.ts";
import { analysisLimits, getSetting } from "../lib/server/settings.ts";
import { derivSymbols, hasFutures, liqOf, lsRatio, openInterest, premium, topRatio, type ForceOrder } from "../lib/market/derivatives.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Bucket = { symbol: string; t: number; long: number; short: number; longN: number; shortN: number; max: number };
const pending = new Map<string, Bucket>();
let received = 0, lastMsg = 0;

function connect(retry = 0) {
  const ws = new WebSocket(`${process.env.BINANCE_FWS || "wss://fstream.binance.com"}/ws/!forceOrder@arr`);
  let ended = false;
  const end = () => { if (ended) return; ended = true; try { ws.close(); } catch {} setTimeout(() => connect(Math.min(retry + 1, 6)), Math.min(60_000, 1000 * 2 ** retry)); };
  ws.onopen = () => { retry = 0; lastMsg = Date.now(); };
  ws.onmessage = (m) => {
    lastMsg = Date.now();
    try {
      const j = JSON.parse(String(m.data)); const x = liqOf(j as ForceOrder); if (!(x.usd > 0)) return; received++;
      const k = `${x.symbol}:${x.t}`; const b = pending.get(k) ?? { symbol: x.symbol, t: x.t, long: 0, short: 0, longN: 0, shortN: 0, max: 0 }; pending.set(k, b);
      if (x.side === "long") { b.long += x.usd; b.longN++; } else { b.short += x.usd; b.shortN++; }
      b.max = Math.max(b.max, x.usd);
    } catch {}
  };
  ws.onclose = end; ws.onerror = end;
  // the exchange drops a connection after 24 hours; reconnect a little before that
  setTimeout(end, 23 * 3600_000);
}

async function flush() {
  const rows = [...pending.values()]; pending.clear(); if (!rows.length) return;
  await db.query(
    `INSERT INTO crypto_liq(symbol,t,long_usd,short_usd,long_n,short_n,max_usd)
     SELECT s, to_timestamp(t), l, sh, ln, sn, mx FROM unnest($1::text[],$2::bigint[],$3::numeric[],$4::numeric[],$5::int[],$6::int[],$7::numeric[]) AS x(s,t,l,sh,ln,sn,mx)
     ON CONFLICT (symbol,t) DO UPDATE SET long_usd=crypto_liq.long_usd+EXCLUDED.long_usd, short_usd=crypto_liq.short_usd+EXCLUDED.short_usd,
       long_n=crypto_liq.long_n+EXCLUDED.long_n, short_n=crypto_liq.short_n+EXCLUDED.short_n, max_usd=greatest(crypto_liq.max_usd, EXCLUDED.max_usd)`,
    [rows.map((r) => r.symbol), rows.map((r) => r.t), rows.map((r) => r.long), rows.map((r) => r.short), rows.map((r) => r.longN), rows.map((r) => r.shortN), rows.map((r) => r.max)]);
}

let snapAt = 0;
async function snapshot() {
  await syncInstruments(); const t = new Date(Math.floor(Date.now() / 300_000) * 300_000);
  for (const i of derivSymbols(analysisLimits(await getSetting("analysis")).derivSymbols)) {
    const tk = i.sources[0].ticker;
    try {
      const [p, oi, ls, top] = await Promise.all([premium(tk), openInterest(tk), lsRatio(tk, "5m", 1).catch(() => []), topRatio(tk, "5m", 1).catch(() => [])]);
      await db.query(`INSERT INTO crypto_deriv(symbol,t,mark,oi,oi_usd,funding,ls_ratio,top_ratio) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
        [tk, t, p.mark, oi, oi * p.mark, +(p.fundingPct / 100).toFixed(8), ls[ls.length - 1]?.ratio ?? null, top[top.length - 1]?.ratio ?? null]);
    } catch (e) { if (hasFutures(tk)) console.error(new Date().toISOString(), "crypto-collect", tk, (e as Error).message); }
    await sleep(250);
  }
  snapAt = Date.now();
}

const once = process.argv.includes("--once");
connect();
do {
  try {
    if (Date.now() - snapAt > 5 * 60_000) await snapshot();
    if (once) await sleep(Number(process.env.COLLECT_SECONDS ?? 20) * 1000);
    await flush();
    const quiet = lastMsg && Date.now() - lastMsg > 30 * 60_000; // no liquidation at all for half an hour: almost surely a dead socket
    await beat("crypto-collect", !quiet, quiet ? "liquidation stream silent" : `${received} liquidations`, 60);
  } catch (e) { console.error(new Date().toISOString(), "crypto-collect", (e as Error).message); await beat("crypto-collect", false, (e as Error).message, 60); }
  if (!once) await sleep(20_000);
} while (!once);
await db.end(); process.exit(0);
