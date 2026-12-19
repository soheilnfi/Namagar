// Pure evaluators for alerts that need candles, drawings, scripts or portfolio values (spec §8).
import type { Candle } from "../market/types";
import { compute } from "../chart/library";
import { candlePatterns } from "../chart/patterns";

export type IndicatorParams = { ind: string; p?: Record<string, number>; line?: number; tf?: string; op: "above" | "below" | "cross_above" | "cross_below"; target?: "value" | "price" };
export type Result = { fire: boolean; bar?: number; now?: number; text?: string };

/** Indicator vs a fixed value, or price vs the indicator line (e.g. close crossing EMA 50), on the last bar. */
export function indicatorCheck(c: Candle[], p: IndicatorParams, value: number): Result {
  if (c.length < 3) return { fire: false };
  const out = compute(p.ind, c, p.p); const line = out?.lines[p.line ?? 0]?.values; if (!line) return { fire: false };
  const i = c.length - 1; const cur = line[i], prev = line[i - 1]; if (!Number.isFinite(cur) || !Number.isFinite(prev)) return { fire: false };
  const price = p.target === "price";
  const x1 = price ? c[i].c - cur : cur - value, x0 = price ? c[i - 1].c - prev : prev - value;
  const fire = p.op === "above" ? x1 > 0 : p.op === "below" ? x1 < 0 : p.op === "cross_above" ? x0 <= 0 && x1 > 0 : x0 >= 0 && x1 < 0;
  return { fire, bar: c[i].t, now: cur };
}
/** Price of a straight line through two (time, price) points, extended both ways. */
export function lineAt(a: { t: number; p: number }, b: { t: number; p: number }, t: number) {
  return b.t === a.t ? b.p : a.p + ((b.p - a.p) * (t - a.t)) / (b.t - a.t);
}
/** Fires when the price moved from one side of the line to the other since the last check. */
export function lineCross(a: { t: number; p: number }, b: { t: number; p: number }, lastPrice: number | null, price: number, now: number): Result {
  const v = lineAt(a, b, now); if (lastPrice == null || !Number.isFinite(v)) return { fire: false, now: v };
  return { fire: (lastPrice - v) * (price - v) < 0 || (price === v && lastPrice !== v), now: v };
}
/** A candle pattern on the last bar (optionally only the given kinds). */
export function patternCheck(c: Candle[], kinds?: string[]): Result {
  if (c.length < 5) return { fire: false };
  const hit = candlePatterns(c, c.length - 1).filter((h) => h.i === c.length - 1 && (!kinds?.length || kinds.includes(h.kind))).sort((a, b) => b.conf - a.conf)[0];
  return hit ? { fire: true, bar: c[c.length - 1].t, text: hit.fa } : { fire: false };
}
/** Today's volume against the average of the previous 20 days. */
export function volumeSpike(c: Candle[], mult: number): Result {
  if (c.length < 6) return { fire: false };
  const prev = c.slice(-21, -1); const avg = prev.reduce((a, k) => a + k.v, 0) / prev.length; const last = c[c.length - 1];
  return { fire: avg > 0 && last.v >= avg * mult, bar: last.t, now: avg ? last.v / avg : 0 };
}
export type Holding = { symbol: string; qty: number; cost: number };
/** Portfolio total P&L %, and per holding loss % and weight %. */
export function portfolioMetrics(h: Holding[], price: (s: string) => number | undefined) {
  const rows = h.filter((x) => x.qty > 0).map((x) => { const p = price(x.symbol); const value = p != null ? p * x.qty : x.cost; return { ...x, value, lossPct: x.cost ? ((x.cost - value) / x.cost) * 100 : 0 }; });
  const cost = rows.reduce((a, r) => a + r.cost, 0), value = rows.reduce((a, r) => a + r.value, 0);
  return { pnlPct: cost ? ((value - cost) / cost) * 100 : 0, value, cost, rows: rows.map((r) => ({ symbol: r.symbol, lossPct: r.lossPct, weightPct: value ? (r.value / value) * 100 : 0 })) };
}
/** Custom message with variables: {symbol} {name} {price} {value} {change} {time} {detail}. */
export function render(tpl: string, v: Record<string, string>) { return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)).slice(0, 500); }
/** Quiet hours in Tehran time, e.g. 23:00–07:00 (may wrap past midnight). */
export function inQuiet(prefs: { quietFrom?: string; quietTo?: string } | null | undefined, d = new Date()) {
  if (!prefs?.quietFrom || !prefs.quietTo || prefs.quietFrom === prefs.quietTo) return false;
  const t = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Tehran" })); const m = t.getHours() * 60 + t.getMinutes();
  const hm = (s: string) => { const [h, mi] = s.split(":").map(Number); return h * 60 + (mi || 0); };
  const a = hm(prefs.quietFrom), b = hm(prefs.quietTo);
  return a < b ? m >= a && m < b : m >= a || m < b;
}
