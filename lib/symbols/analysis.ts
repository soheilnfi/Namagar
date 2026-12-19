// Symbol page figures from daily candles: performance, 52-week range, indicator summary (technicals tab) and
// seasonality. Labels are descriptive (bullish/bearish readings of each indicator), never buy/sell advice.
import type { Candle } from "../market/types";
import { sma, ema, rsi, macd } from "../chart/indicators";
import { rma, highest, lowest } from "../chart/library";

export type Vote = 1 | 0 | -1;
export type Reading = { name: string; value: number | null; vote: Vote };
const last = (v: number[]) => { for (let i = v.length - 1; i >= 0; i--) if (Number.isFinite(v[i])) return v[i]; return NaN; };
const prev = (v: number[]) => { let seen = false; for (let i = v.length - 1; i >= 0; i--) if (Number.isFinite(v[i])) { if (seen) return v[i]; seen = true; } return NaN; };
const ok = (x: number) => Number.isFinite(x);

export function oscillators(c: Candle[]): Reading[] {
  const cl = c.map((k) => k.c), hi = c.map((k) => k.h), lo = c.map((k) => k.l); const out: Reading[] = [];
  const r = rsi(cl, 14); const rv = last(r), rp = prev(r);
  out.push({ name: "RSI (14)", value: ok(rv) ? rv : null, vote: !ok(rv) ? 0 : rv < 30 && rv > rp ? 1 : rv > 70 && rv < rp ? -1 : 0 });
  const hh = highest(hi, 14), ll = lowest(lo, 14);
  const kRaw = cl.map((x, i) => (ok(hh[i]) && hh[i] !== ll[i] ? ((x - ll[i]) / (hh[i] - ll[i])) * 100 : NaN));
  const k = sma(kRaw.map((x) => (ok(x) ? x : 0)), 3).map((x, i) => (i < 16 ? NaN : x)); const d = sma(k.map((x) => (ok(x) ? x : 0)), 3).map((x, i) => (i < 18 ? NaN : x));
  const kv = last(k), dv = last(d);
  out.push({ name: "استوکاستیک %K (14, 3, 3)", value: ok(kv) ? kv : null, vote: !ok(kv) ? 0 : kv < 20 && kv > dv ? 1 : kv > 80 && kv < dv ? -1 : 0 });
  const tp = c.map((x) => (x.h + x.l + x.c) / 3); const tpS = sma(tp, 20);
  const md = tp.map((_, i) => (i < 19 ? NaN : tp.slice(i - 19, i + 1).reduce((a, x) => a + Math.abs(x - tpS[i]), 0) / 20));
  const cci = tp.map((x, i) => (ok(md[i]) && md[i] ? (x - tpS[i]) / (0.015 * md[i]) : NaN)); const cv = last(cci), cp = prev(cci);
  out.push({ name: "CCI (20)", value: ok(cv) ? cv : null, vote: !ok(cv) ? 0 : cv < -100 && cv > cp ? 1 : cv > 100 && cv < cp ? -1 : 0 });
  // ADX with directional movement
  const up = hi.map((h, i) => (i ? Math.max(0, h - hi[i - 1]) : 0)), dn = lo.map((l, i) => (i ? Math.max(0, lo[i - 1] - l) : 0));
  const pdm = up.map((u, i) => (u > dn[i] ? u : 0)), ndm = dn.map((x, i) => (x > up[i] ? x : 0));
  const tr = c.map((x, i) => (i ? Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c)) : x.h - x.l));
  const atr = rma(tr, 14), pdi = rma(pdm, 14).map((x, i) => (100 * x) / atr[i]), ndi = rma(ndm, 14).map((x, i) => (100 * x) / atr[i]);
  const dx = pdi.map((p, i) => (p + ndi[i] ? (100 * Math.abs(p - ndi[i])) / (p + ndi[i]) : NaN)); const adx = rma(dx.map((x) => (ok(x) ? x : 0)), 14);
  const av = last(adx), ap = prev(adx);
  out.push({ name: "ADX (14)", value: ok(av) ? av : null, vote: !ok(av) || av < 20 || av < ap ? 0 : last(pdi) > last(ndi) ? 1 : -1 });
  const mid = c.map((x) => (x.h + x.l) / 2); const ao = sma(mid, 5).map((x, i) => x - sma(mid, 34)[i]); const aov = last(ao), aop = prev(ao);
  out.push({ name: "نوسان‌گر شگفت‌انگیز (AO)", value: ok(aov) ? aov : null, vote: !ok(aov) ? 0 : aov > 0 && aov > aop ? 1 : aov < 0 && aov < aop ? -1 : 0 });
  const mom = cl.map((x, i) => (i >= 10 ? x - cl[i - 10] : NaN)); const mv = last(mom), mp = prev(mom);
  out.push({ name: "مومنتوم (10)", value: ok(mv) ? mv : null, vote: !ok(mv) ? 0 : mv > mp ? 1 : mv < mp ? -1 : 0 });
  const m = macd(cl); const ml = last(m.line), ms = last(m.signal);
  out.push({ name: "MACD (12, 26)", value: ok(ml) ? ml : null, vote: !ok(ml) || !ok(ms) ? 0 : ml > ms ? 1 : -1 });
  const wr = cl.map((x, i) => (ok(hh[i]) && hh[i] !== ll[i] ? ((hh[i] - x) / (hh[i] - ll[i])) * -100 : NaN)); const wv = last(wr), wp = prev(wr);
  out.push({ name: "ویلیامز %R (14)", value: ok(wv) ? wv : null, vote: !ok(wv) ? 0 : wv < -80 && wv > wp ? 1 : wv > -20 && wv < wp ? -1 : 0 });
  return out;
}
export function movingAverages(c: Candle[]): Reading[] {
  const cl = c.map((k) => k.c); const px = cl[cl.length - 1]; const out: Reading[] = [];
  for (const n of [10, 20, 30, 50, 100, 200]) for (const [nm, f] of [["EMA", ema], ["SMA", sma]] as const) {
    const v = last(f(cl, n)); out.push({ name: `${nm} (${n})`, value: ok(v) ? v : null, vote: !ok(v) ? 0 : px > v ? 1 : px < v ? -1 : 0 });
  }
  return out;
}
export type Summary = { buy: number; sell: number; neutral: number; score: number; label: string };
export function summarize(rs: Reading[]): Summary {
  const counted = rs.filter((r) => r.value != null);
  const buy = counted.filter((r) => r.vote === 1).length, sell = counted.filter((r) => r.vote === -1).length, neutral = counted.length - buy - sell;
  const score = counted.length ? (buy - sell) / counted.length : 0;
  return { buy, sell, neutral, score, label: labelOf(score) };
}
export const labelOf = (s: number) => (s > 0.5 ? "صعودی قوی" : s > 0.1 ? "صعودی" : s < -0.5 ? "نزولی قوی" : s < -0.1 ? "نزولی" : "خنثی");

/** Percent change from the close at or before `days` ago to the last close. */
export function perf(c: Candle[], days: number): number | null {
  if (c.length < 2) return null; const end = c[c.length - 1]; const t = end.t - days * 86400;
  let i = c.length - 1; while (i > 0 && c[i].t > t) i--; if (c[i].t > t) return null;
  return ((end.c - c[i].c) / c[i].c) * 100;
}
export function ytd(c: Candle[]): number | null {
  if (!c.length) return null; const y = new Date(c[c.length - 1].t * 1000).getUTCFullYear(); const start = Date.UTC(y, 0, 1) / 1000;
  const before = [...c].reverse().find((k) => k.t < start); return before ? ((c[c.length - 1].c - before.c) / before.c) * 100 : null;
}
export function keyStats(c: Candle[]) {
  const yr = c.filter((k) => k.t > c[c.length - 1].t - 365 * 86400);
  const vol30 = c.slice(-30).map((k) => k.v); const rets = c.slice(-31).map((k, i, a) => (i ? Math.log(k.c / a[i - 1].c) : 0)).slice(1);
  const sd = rets.length ? Math.sqrt(rets.reduce((a, x) => a + x * x, 0) / rets.length - (rets.reduce((a, x) => a + x, 0) / rets.length) ** 2) : 0;
  return {
    high52: yr.length ? Math.max(...yr.map((k) => k.h)) : null, low52: yr.length ? Math.min(...yr.map((k) => k.l)) : null,
    avgVol30: vol30.length ? vol30.reduce((a, x) => a + x, 0) / vol30.length : null, lastVol: c[c.length - 1]?.v ?? null,
    vol30: sd * Math.sqrt(365) * 100, dayHigh: c[c.length - 1]?.h ?? null, dayLow: c[c.length - 1]?.l ?? null, open: c[c.length - 1]?.o ?? null, prevClose: c[c.length - 2]?.c ?? null,
    perf: { "۱ هفته": perf(c, 7), "۱ ماه": perf(c, 30), "۳ ماه": perf(c, 91), "۶ ماه": perf(c, 182), "از ابتدای سال": ytd(c), "۱ سال": perf(c, 365), "۵ سال": perf(c, 1826) },
  };
}
/** Monthly returns by year (Gregorian months, UTC) and the average / share of positive years per month. */
export function seasonals(c: Candle[]) {
  const byYm = new Map<string, { o: number; c: number }>();
  for (const k of c) { const d = new Date(k.t * 1000); const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`; const e = byYm.get(key); if (e) e.c = k.c; else byYm.set(key, { o: k.o || k.c, c: k.c }); }
  // use the previous month's close as the base when available (no gaps between months)
  const keys = [...byYm.keys()]; const years = new Map<number, (number | null)[]>();
  keys.forEach((key, i) => {
    const [y, m] = key.split("-").map(Number); const base = i ? byYm.get(keys[i - 1])!.c : byYm.get(key)!.o;
    if (!years.has(y)) years.set(y, Array(12).fill(null)); years.get(y)![m] = base ? ((byYm.get(key)!.c - base) / base) * 100 : null;
  });
  if (keys.length) { const [y, m] = keys[0].split("-").map(Number); years.get(y)![m] = null; } // first month is partial
  const avg = Array.from({ length: 12 }, (_, m) => { const xs = [...years.values()].map((r) => r[m]).filter((x): x is number => x != null); return { avg: xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null, up: xs.length ? (xs.filter((x) => x > 0).length / xs.length) * 100 : null, n: xs.length }; });
  return { years: [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, months]) => ({ year, months })), avg };
}
