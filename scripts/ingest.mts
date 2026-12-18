// Background ingest: keeps the candle archive filled even with no viewers.
// Run as its own process: `npm run ingest` (loops) or `npm run ingest -- --once`.
import { INSTRUMENTS } from "../lib/market/instruments.ts";
import { getSeries } from "../lib/market/registry.ts";
import type { Timeframe } from "../lib/market/types.ts";

const INTRADAY: Timeframe[] = ["1h", "4h", "1D", "1W"];
const once = process.argv.includes("--once");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function round() {
  let ok = 0, fail = 0;
  for (const inst of INSTRUMENTS) {
    for (const tf of inst.timeframes ?? INTRADAY) {
      try { await getSeries(inst.symbol, tf, 1000); ok++; }
      catch (e) { fail++; console.error(new Date().toISOString(), inst.symbol, tf, (e as Error).message); }
      await sleep(300); // be gentle with free sources
    }
  }
  console.log(new Date().toISOString(), `ingest round: ${ok} ok, ${fail} failed`);
}

do {
  await round();
  if (!once) await sleep(15 * 60_000);
} while (!once);
process.exit(0);
