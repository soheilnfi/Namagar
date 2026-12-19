// Similar symbols for a symbol page, cached for an hour per symbol (each look-up reads up to 24 daily series).
import { INSTRUMENTS } from "../market/instruments";
import { getSeries } from "../market/registry";
import { similar } from "../ai/insights";
import type { Candle } from "../market/types";

const cache = new Map<string, { at: number; v: { symbol: string; r: number }[] }>();
const CROSS = ["USDIRT", "GERAM18", "SEKKEH", "XAUUSD", "BTCUSDT", "USDTIRT", "ETHUSDT"];
export async function similarSymbols(sym: string, candles: Candle[]) {
  const hit = cache.get(sym); if (hit && Date.now() - hit.at < 3600_000) return hit.v;
  const me = INSTRUMENTS.find((i) => i.symbol === sym);
  const pool = [...new Set([...INSTRUMENTS.filter((i) => i.market === me?.market && !i.symbol.startsWith("TSE_")).map((i) => i.symbol).slice(0, 18), ...CROSS])].filter((s) => s !== sym).slice(0, 24);
  const others = (await Promise.all(pool.map(async (s) => ({ symbol: s, candles: (await getSeries(s, "1D", 300).catch(() => null))?.candles ?? [] })))).filter((o) => o.candles.length > 60);
  const v = similar(candles, others, 6); cache.set(sym, { at: Date.now(), v }); if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return v;
}
