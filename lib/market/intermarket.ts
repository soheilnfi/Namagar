// Putting markets that keep different calendars and currencies side by side: closes keyed by day, dollar prices
// turned into toman with the free-market dollar of the same day, correlation on days both traded, and performance
// indexed to 100. Pure functions; the series come from lib/server/assets.
import type { Candle } from "./types";
import { correlation, dailyReturns } from "../ai/insights";

const DAY = 86400;
/** Close of each UTC day. */
export type DayClose = Map<number, number>;
export const byDay = (pts: { t: number; c: number }[]): DayClose => { const m: DayClose = new Map(); for (const p of pts) if (p.c > 0 && Number.isFinite(p.c)) m.set(Math.floor(p.t / DAY), p.c); return m; };
/** The close on `day`, or the last one before it (markets closed on Fridays and holidays), at most `back` days old. */
export function valueAt(s: DayClose, day: number, back = 7): number | null { for (let d = day; d >= day - back; d--) { const v = s.get(d); if (v !== undefined) return v; } return null; }
export const lastDay = (s: DayClose) => { let m = -Infinity; for (const d of s.keys()) if (d > m) m = d; return m; };
/** A dollar-priced series in toman: each day times the free dollar of that day (or the last quoted before it). Days without a dollar quote are dropped. */
export function inToman(asset: DayClose, usd: DayClose): DayClose {
  const out: DayClose = new Map(); for (const [d, v] of asset) { const r = valueAt(usd, d); if (r != null) out.set(d, v * r); } return out;
}
/** Days on which every series has a close, oldest first, from `from` on. */
export function sharedDays(series: DayClose[], from = -Infinity): number[] {
  if (!series.length) return []; const [first, ...rest] = [...series].sort((a, b) => a.size - b.size);
  return [...first.keys()].filter((d) => d >= from && rest.every((s) => s.has(d))).sort((a, b) => a - b);
}
const asCandles = (s: DayClose, days: number[]): Candle[] => days.map((d) => { const c = s.get(d)!; return { t: d * DAY, o: c, h: c, l: c, c, v: 0 }; });
/** Correlation of the returns of two series over the days both traded since `from`. Returns run from one shared day
 *  to the next, so a weekend in one market is not compared with a single day in the other. Null under `min` returns. */
export function pairCorrelation(a: DayClose, b: DayClose, from: number, min: number): { r: number | null; n: number } {
  const days = sharedDays([a, b], from); const n = Math.max(0, days.length - 1);
  return { r: n >= min ? correlation(dailyReturns(asCandles(a, days)), dailyReturns(asCandles(b, days)), min) : null, n };
}
/** Symmetric matrix of pairCorrelation; the diagonal is 1. */
export function corrMatrix(series: DayClose[], from: number, min: number): (number | null)[][] {
  const m = series.map(() => series.map(() => null as number | null));
  for (let i = 0; i < series.length; i++) { m[i][i] = 1; for (let j = i + 1; j < series.length; j++) m[i][j] = m[j][i] = pairCorrelation(series[i], series[j], from, min).r; }
  return m;
}
/** The series from `from` on with its value at `from` (or the last close before it) as 100. Empty when it has no price there. */
export function indexed(s: DayClose, from: number): { t: number; v: number }[] {
  const base = valueAt(s, from); if (base == null) return [];
  return [...s].filter(([d]) => d >= from).sort((a, b) => a[0] - b[0]).map(([d, v]) => ({ t: d * DAY, v: (v / base) * 100 }));
}
