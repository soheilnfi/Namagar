// One row of the multi-timeframe table: the same technical summary the symbol page shows, per timeframe.
import type { Candle } from "../market/types";
import { ema, rsi } from "../chart/indicators";
import { movingAverages, oscillators, summarize, labelOf } from "./analysis";

export type MtfRow = { tf: string; score: number; label: string; osc: number; ma: number; rsi: number | null; /** price against its 50 and 200 averages: 2 above both … -2 below both */ trend: number; changePct: number; bars: number };
const last = (v: number[]) => { for (let i = v.length - 1; i >= 0; i--) if (Number.isFinite(v[i])) return v[i]; return NaN; };
export function mtfRow(tf: string, c: Candle[]): MtfRow | null {
  if (c.length < 30) return null; // not enough bars for a single reading
  const o = summarize(oscillators(c)), m = summarize(movingAverages(c)), all = summarize([...oscillators(c), ...movingAverages(c)]);
  const cl = c.map((k) => k.c); const px = cl[cl.length - 1]; const e50 = last(ema(cl, 50)), e200 = last(ema(cl, 200)); const r = last(rsi(cl, 14));
  const side = (e: number) => (!Number.isFinite(e) ? 0 : px > e ? 1 : px < e ? -1 : 0);
  const prev = cl[cl.length - 2];
  return { tf, score: all.score, label: all.label, osc: o.score, ma: m.score, rsi: Number.isFinite(r) ? r : null, trend: side(e50) + side(e200), changePct: prev ? ((px - prev) / prev) * 100 : 0, bars: c.length };
}
/** How far the timeframes agree: mean score, and the share of rows on the majority side. */
export function alignment(rows: MtfRow[]) {
  if (!rows.length) return null; const mean = rows.reduce((a, r) => a + r.score, 0) / rows.length;
  const up = rows.filter((r) => r.score > 0.1).length, down = rows.filter((r) => r.score < -0.1).length;
  return { score: mean, label: labelOf(mean), up, down, flat: rows.length - up - down, agree: Math.max(up, down) / rows.length };
}
