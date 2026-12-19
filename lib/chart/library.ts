// Indicator catalogue for the chart. Each entry is pure math over candles: output arrays align with the
// input, NaN where undefined. "main" draws over price, "sub" in its own pane below.
import type { Candle } from "../market/types";
import { sma, ema, rsi as rsiFn, macd as macdFn, bollinger } from "./indicators";

export type Line = { key: string; values: number[]; color?: string; dash?: boolean; hist?: boolean; dots?: boolean };
export type Output = { lines: Line[]; levels?: number[]; range?: [number, number]; fill?: [string, string] };
export type Param = { key: string; fa: string; def: number; min?: number; max?: number; step?: number };
export type Indicator = { id: string; fa: string; en: string; pane: "main" | "sub"; group: Group; params: Param[]; calc: (c: Candle[], p: Record<string, number>) => Output };
export type Group = "ma" | "band" | "trend" | "osc" | "vol" | "volume" | "other";
export const GROUP_FA: Record<Group, string> = { ma: "میانگین‌ها", band: "باندها و کانال‌ها", trend: "روند", osc: "نوسانگرها", vol: "نوسان‌پذیری", volume: "حجم", other: "سایر" };

const N = (n: number) => new Array(n).fill(NaN) as number[];
const P = (key: string, fa: string, def: number, min = 1, max = 500, step = 1): Param => ({ key, fa, def, min, max, step });
const len = P("length", "دوره", 14);
const src = (c: Candle[]) => c.map((k) => k.c);
const hl2 = (c: Candle[]) => c.map((k) => (k.h + k.l) / 2);
const hlc3 = (c: Candle[]) => c.map((k) => (k.h + k.l + k.c) / 3);

// ---------- building blocks ----------
export function wma(v: number[], n: number) {
  const out = N(v.length); const d = (n * (n + 1)) / 2;
  for (let i = n - 1; i < v.length; i++) { let s = 0; for (let j = 0; j < n; j++) s += v[i - j] * (n - j); out[i] = s / d; }
  return out;
}
/** Wilder's smoothing (RMA), skipping a leading NaN run. */
export function rma(v: number[], n: number) {
  const out = N(v.length); let start = v.findIndex((x) => !Number.isNaN(x)); if (start < 0 || v.length - start < n) return out;
  let s = 0; for (let i = start; i < start + n; i++) s += v[i]; let r = s / n; out[start + n - 1] = r;
  for (let i = start + n; i < v.length; i++) { r = (r * (n - 1) + v[i]) / n; out[i] = r; }
  return out;
}
/** EMA that tolerates a leading NaN run (for chained smoothing). */
export function emaN(v: number[], n: number) {
  const out = N(v.length); const start = v.findIndex((x) => !Number.isNaN(x)); if (start < 0) return out;
  const e = ema(v.slice(start), n); e.forEach((x, i) => (out[start + i] = x)); return out;
}
export function smaN(v: number[], n: number) {
  const out = N(v.length); const start = v.findIndex((x) => !Number.isNaN(x)); if (start < 0) return out;
  const e = sma(v.slice(start), n); e.forEach((x, i) => (out[start + i] = x)); return out;
}
export function stdev(v: number[], n: number) {
  const m = sma(v, n); const out = N(v.length);
  for (let i = n - 1; i < v.length; i++) { let q = 0; for (let j = i - n + 1; j <= i; j++) q += (v[j] - m[i]) ** 2; out[i] = Math.sqrt(q / n); }
  return out;
}
export function highest(v: number[], n: number) { const out = N(v.length); for (let i = n - 1; i < v.length; i++) { let m = -Infinity; for (let j = i - n + 1; j <= i; j++) m = Math.max(m, v[j]); out[i] = m; } return out; }
export function lowest(v: number[], n: number) { const out = N(v.length); for (let i = n - 1; i < v.length; i++) { let m = Infinity; for (let j = i - n + 1; j <= i; j++) m = Math.min(m, v[j]); out[i] = m; } return out; }
export function trueRange(c: Candle[]) { return c.map((k, i) => (i ? Math.max(k.h - k.l, Math.abs(k.h - c[i - 1].c), Math.abs(k.l - c[i - 1].c)) : k.h - k.l)); }
export function atr(c: Candle[], n: number) { return rma(trueRange(c), n); }
const change = (v: number[], n = 1) => v.map((x, i) => (i >= n ? x - v[i - n] : NaN));
const sum = (v: number[], n: number) => { const out = N(v.length); let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) out[i] = s; } return out; };
function hma(v: number[], n: number) { const half = wma(v, Math.max(1, Math.floor(n / 2))), full = wma(v, n); return wma(v.map((_, i) => 2 * half[i] - full[i]).map((x) => x), Math.max(1, Math.round(Math.sqrt(n)))).map((x, i) => (Number.isNaN(full[i]) ? NaN : x)); }
function hmaSafe(v: number[], n: number) { const half = wma(v, Math.max(1, Math.floor(n / 2))), full = wma(v, n); const raw = v.map((_, i) => 2 * half[i] - full[i]); const s = raw.findIndex((x) => !Number.isNaN(x)); const out = N(v.length); if (s < 0) return out; wma(raw.slice(s), Math.max(1, Math.round(Math.sqrt(n)))).forEach((x, i) => (out[s + i] = x)); return out; }
void hma;
function dmi(c: Candle[], n: number) {
  const up = c.map((k, i) => (i ? k.h - c[i - 1].h : NaN)), dn = c.map((k, i) => (i ? c[i - 1].l - k.l : NaN));
  const pdm = up.map((u, i) => (i && u > dn[i] && u > 0 ? u : 0)), mdm = dn.map((d, i) => (i && d > up[i] && d > 0 ? d : 0));
  const tr = rma(trueRange(c), n), p = rma(pdm, n), m = rma(mdm, n);
  const pdi = p.map((x, i) => (100 * x) / tr[i]), mdi = m.map((x, i) => (100 * x) / tr[i]);
  const dx = pdi.map((x, i) => (100 * Math.abs(x - mdi[i])) / (x + mdi[i] || 1));
  return { pdi, mdi, adx: rma(dx, n) };
}
function stoch(c: Candle[], k: number, ks: number, d: number) {
  const hh = highest(c.map((x) => x.h), k), ll = lowest(c.map((x) => x.l), k);
  const raw = c.map((x, i) => (100 * (x.c - ll[i])) / (hh[i] - ll[i] || 1));
  const K = smaN(raw, ks); return { K, D: smaN(K, d) };
}
function supertrend(c: Candle[], n: number, mult: number) {
  const a = atr(c, n); const out = N(c.length); const dir = N(c.length); let up = NaN, dn = NaN, d = 1;
  for (let i = 0; i < c.length; i++) {
    if (Number.isNaN(a[i])) continue; const m = (c[i].h + c[i].l) / 2;
    let u = m - mult * a[i], l = m + mult * a[i];
    if (!Number.isNaN(up) && c[i - 1].c > up) u = Math.max(u, up);
    if (!Number.isNaN(dn) && c[i - 1].c < dn) l = Math.min(l, dn);
    if (d === -1 && c[i].c > dn) d = 1; else if (d === 1 && c[i].c < up) d = -1;
    up = u; dn = l; out[i] = d === 1 ? u : l; dir[i] = d;
  }
  return { line: out, dir };
}
function psar(c: Candle[], step: number, max: number) {
  const out = N(c.length); if (c.length < 2) return out;
  let long = c[1].c >= c[0].c, af = step, ep = long ? c[0].h : c[0].l, sar = long ? c[0].l : c[0].h;
  for (let i = 1; i < c.length; i++) {
    sar = sar + af * (ep - sar);
    if (long) { sar = Math.min(sar, c[i - 1].l, i > 1 ? c[i - 2].l : c[i - 1].l); if (c[i].l < sar) { long = false; sar = ep; ep = c[i].l; af = step; } else if (c[i].h > ep) { ep = c[i].h; af = Math.min(max, af + step); } }
    else { sar = Math.max(sar, c[i - 1].h, i > 1 ? c[i - 2].h : c[i - 1].h); if (c[i].h > sar) { long = true; sar = ep; ep = c[i].h; af = step; } else if (c[i].l < ep) { ep = c[i].l; af = Math.min(max, af + step); } }
    out[i] = sar;
  }
  return out;
}
/** Session VWAP: resets at each calendar day (UTC+3:30) for intraday data, cumulative over the whole series otherwise. */
function vwap(c: Candle[]) {
  const out = N(c.length); let pv = 0, vv = 0, day = "";
  const intraday = c.length > 1 && c[1].t - c[0].t < 86400;
  for (let i = 0; i < c.length; i++) {
    const d = new Date((c[i].t + 12600) * 1000).toISOString().slice(0, 10);
    if (intraday && d !== day) { pv = 0; vv = 0; day = d; }
    const tp = (c[i].h + c[i].l + c[i].c) / 3; pv += tp * c[i].v; vv += c[i].v; out[i] = vv ? pv / vv : tp;
  }
  return out;
}
function ichimoku(c: Candle[], t: number, k: number, s: number, disp: number) {
  const mid = (n: number) => { const h = highest(c.map((x) => x.h), n), l = lowest(c.map((x) => x.l), n); return h.map((x, i) => (x + l[i]) / 2); };
  const ten = mid(t), kij = mid(k), sb = mid(s); const n = c.length;
  const shiftF = (v: number[]) => { const o = N(n); for (let i = 0; i + disp < n; i++) o[i + disp] = v[i]; return o; }; // forward (clipped at the last bar)
  const spanA = shiftF(ten.map((x, i) => (x + kij[i]) / 2)), spanB = shiftF(sb);
  const chikou = N(n); for (let i = disp; i < n; i++) chikou[i - disp] = c[i].c;
  return { ten, kij, spanA, spanB, chikou };
}
/** Classic floor pivots from the previous higher-timeframe period (day for intraday, month for daily). */
function pivots(c: Candle[]) {
  const P_ = N(c.length), R1 = N(c.length), S1 = N(c.length), R2 = N(c.length), S2 = N(c.length);
  if (c.length < 2) return { P: P_, R1, S1, R2, S2 };
  const daily = c[1].t - c[0].t >= 86400; const key = (t: number) => new Date((t + 12600) * 1000).toISOString().slice(0, daily ? 7 : 10);
  let prev: { h: number; l: number; c: number } | null = null, cur = { h: -Infinity, l: Infinity, c: NaN }, k = key(c[0].t);
  for (let i = 0; i < c.length; i++) {
    const kk = key(c[i].t); if (kk !== k) { prev = cur; cur = { h: -Infinity, l: Infinity, c: NaN }; k = kk; }
    cur.h = Math.max(cur.h, c[i].h); cur.l = Math.min(cur.l, c[i].l); cur.c = c[i].c;
    if (prev) { const p = (prev.h + prev.l + prev.c) / 3; P_[i] = p; R1[i] = 2 * p - prev.l; S1[i] = 2 * p - prev.h; R2[i] = p + (prev.h - prev.l); S2[i] = p - (prev.h - prev.l); }
  }
  return { P: P_, R1, S1, R2, S2 };
}
function linreg(v: number[], n: number) {
  const out = N(v.length);
  for (let i = n - 1; i < v.length; i++) { let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let j = 0; j < n; j++) { const y = v[i - n + 1 + j]; sx += j; sy += y; sxy += j * y; sxx += j * j; } const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); const a = (sy - b * sx) / n; out[i] = a + b * (n - 1); }
  return out;
}
function kama(v: number[], n: number, f = 2, s = 30) {
  const out = N(v.length); if (v.length <= n) return out; const fs = 2 / (f + 1), ss = 2 / (s + 1); let k = v[n - 1]; out[n - 1] = k;
  for (let i = n; i < v.length; i++) { let vol = 0; for (let j = i - n + 1; j <= i; j++) vol += Math.abs(v[j] - v[j - 1]); const er = vol ? Math.abs(v[i] - v[i - n]) / vol : 0; const sc = (er * (fs - ss) + ss) ** 2; k = k + sc * (v[i] - k); out[i] = k; }
  return out;
}
function alma(v: number[], n: number, off = 0.85, sig = 6) {
  const out = N(v.length); const m = off * (n - 1), s = n / sig; const w = Array.from({ length: n }, (_, i) => Math.exp(-((i - m) ** 2) / (2 * s * s))); const ws = w.reduce((a, b) => a + b, 0);
  for (let i = n - 1; i < v.length; i++) { let x = 0; for (let j = 0; j < n; j++) x += v[i - n + 1 + j] * w[j]; out[i] = x / ws; }
  return out;
}
function zigzag(c: Candle[], pct: number) {
  const out = N(c.length); if (!c.length) return out; let dir = 0, ext = c[0].c, at = 0; out[0] = c[0].c;
  for (let i = 1; i < c.length; i++) {
    if (dir >= 0 && c[i].h > ext) { ext = c[i].h; at = i; if (dir === 0) dir = 1; }
    else if (dir <= 0 && c[i].l < ext) { ext = c[i].l; at = i; if (dir === 0) dir = -1; }
    if (dir === 1 && c[i].l < ext * (1 - pct / 100)) { out[at] = ext; dir = -1; ext = c[i].l; at = i; }
    else if (dir === -1 && c[i].h > ext * (1 + pct / 100)) { out[at] = ext; dir = 1; ext = c[i].h; at = i; }
  }
  out[at] = ext;
  // connect the pivots linearly so the line is continuous
  let last = -1; for (let i = 0; i < out.length; i++) if (!Number.isNaN(out[i])) { if (last >= 0) for (let j = last + 1; j < i; j++) out[j] = out[last] + ((out[i] - out[last]) * (j - last)) / (i - last); last = i; }
  return out;
}

// ---------- catalogue ----------
const one = (key: string, values: number[], color?: string): Output => ({ lines: [{ key, values, color }] });
const MA = (id: string, fa: string, en: string, f: (v: number[], n: number) => number[], def = 20): Indicator => ({ id, fa, en, pane: "main", group: "ma", params: [P("length", "دوره", def)], calc: (c, p) => one(`${en} ${p.length}`, f(src(c), p.length)) });

export const LIBRARY: Indicator[] = [
  MA("sma", "میانگین متحرک ساده", "SMA", sma),
  MA("ema", "میانگین متحرک نمایی", "EMA", ema),
  MA("wma", "میانگین متحرک وزنی", "WMA", wma),
  MA("hma", "میانگین متحرک هال", "HMA", hmaSafe),
  MA("rma", "میانگین هموار وایلدر", "RMA", rma),
  MA("dema", "میانگین نمایی دوگانه", "DEMA", (v, n) => { const e = ema(v, n), ee = emaN(e, n); return e.map((x, i) => 2 * x - ee[i]); }),
  MA("tema", "میانگین نمایی سه‌گانه", "TEMA", (v, n) => { const e = ema(v, n), ee = emaN(e, n), eee = emaN(ee, n); return e.map((x, i) => 3 * x - 3 * ee[i] + eee[i]); }),
  MA("kama", "میانگین تطبیقی کافمن", "KAMA", kama, 10),
  MA("alma", "میانگین آرنو لگو", "ALMA", alma, 9),
  MA("lsma", "رگرسیون خطی", "LSMA", linreg, 25),
  { id: "vwma", fa: "میانگین وزنی حجمی", en: "VWMA", pane: "main", group: "ma", params: [P("length", "دوره", 20)], calc: (c, p) => { const pv = sum(c.map((k) => k.c * k.v), p.length), vv = sum(c.map((k) => k.v), p.length); return one(`VWMA ${p.length}`, pv.map((x, i) => x / (vv[i] || NaN))); } },
  { id: "mac", fa: "تقاطع دو میانگین", en: "MA Cross", pane: "main", group: "ma", params: [P("fast", "سریع", 9), P("slow", "کند", 21)], calc: (c, p) => ({ lines: [{ key: `EMA ${p.fast}`, values: ema(src(c), p.fast), color: "#26a69a" }, { key: `EMA ${p.slow}`, values: ema(src(c), p.slow), color: "#ef5350" }] }) },
  { id: "ribbon", fa: "نوار میانگین‌ها", en: "MA Ribbon", pane: "main", group: "ma", params: [P("start", "کوتاه‌ترین", 10), P("step", "گام", 10)], calc: (c, p) => ({ lines: Array.from({ length: 6 }, (_, k) => ({ key: `EMA ${p.start + k * p.step}`, values: ema(src(c), p.start + k * p.step), color: `hsl(${200 - k * 30} 80% 55%)` })) }) },
  { id: "vwap", fa: "میانگین وزنی حجمی روزانه", en: "VWAP", pane: "main", group: "ma", params: [], calc: (c) => one("VWAP", vwap(c), "#ab47bc") },

  { id: "bb", fa: "باند بولینگر", en: "BB", pane: "main", group: "band", params: [P("length", "دوره", 20), P("mult", "ضریب", 2, 0.5, 5, 0.1)], calc: (c, p) => { const b = bollinger(src(c), p.length, p.mult); return { lines: [{ key: `BB ${p.length}`, values: b.mid }, { key: "BB+", values: b.up, dash: true }, { key: "BB-", values: b.lo, dash: true }] }; } },
  { id: "keltner", fa: "کانال کلتنر", en: "Keltner", pane: "main", group: "band", params: [P("length", "دوره", 20), P("mult", "ضریب", 2, 0.5, 5, 0.1)], calc: (c, p) => { const m = ema(src(c), p.length), a = atr(c, p.length); return { lines: [{ key: `KC ${p.length}`, values: m }, { key: "KC+", values: m.map((x, i) => x + p.mult * a[i]), dash: true }, { key: "KC-", values: m.map((x, i) => x - p.mult * a[i]), dash: true }] }; } },
  { id: "donchian", fa: "کانال دانچیان", en: "Donchian", pane: "main", group: "band", params: [P("length", "دوره", 20)], calc: (c, p) => { const h = highest(c.map((k) => k.h), p.length), l = lowest(c.map((k) => k.l), p.length); return { lines: [{ key: "DC+", values: h }, { key: `DC ${p.length}`, values: h.map((x, i) => (x + l[i]) / 2), dash: true }, { key: "DC-", values: l }] }; } },
  { id: "env", fa: "پوش میانگین", en: "Envelope", pane: "main", group: "band", params: [P("length", "دوره", 20), P("pct", "درصد", 2.5, 0.1, 50, 0.1)], calc: (c, p) => { const m = sma(src(c), p.length); return { lines: [{ key: `ENV ${p.length}`, values: m }, { key: "ENV+", values: m.map((x) => x * (1 + p.pct / 100)), dash: true }, { key: "ENV-", values: m.map((x) => x * (1 - p.pct / 100)), dash: true }] }; } },
  { id: "ichimoku", fa: "ابر ایچیموکو", en: "Ichimoku", pane: "main", group: "band", params: [P("tenkan", "تنکان", 9), P("kijun", "کیجون", 26), P("senkou", "سنکو B", 52)], calc: (c, p) => { const x = ichimoku(c, p.tenkan, p.kijun, p.senkou, p.kijun); return { lines: [{ key: "Tenkan", values: x.ten, color: "#2962ff" }, { key: "Kijun", values: x.kij, color: "#b71c1c" }, { key: "Senkou A", values: x.spanA, color: "#43a047" }, { key: "Senkou B", values: x.spanB, color: "#e53935" }, { key: "Chikou", values: x.chikou, color: "#9e9e9e" }], fill: ["Senkou A", "Senkou B"] }; } },
  { id: "pivots", fa: "نقاط پیوت کلاسیک", en: "Pivots", pane: "main", group: "band", params: [], calc: (c) => { const x = pivots(c); return { lines: [{ key: "R2", values: x.R2, dash: true, color: "#ef5350" }, { key: "R1", values: x.R1, dash: true, color: "#ef5350" }, { key: "P", values: x.P, color: "#ff9800" }, { key: "S1", values: x.S1, dash: true, color: "#26a69a" }, { key: "S2", values: x.S2, dash: true, color: "#26a69a" }] }; } },
  { id: "lrc", fa: "کانال رگرسیون خطی", en: "LinReg Channel", pane: "main", group: "band", params: [P("length", "دوره", 100), P("mult", "انحراف", 2, 0.5, 5, 0.1)], calc: (c, p) => { const m = linreg(src(c), p.length), s = stdev(src(c), p.length); return { lines: [{ key: "LR", values: m }, { key: "LR+", values: m.map((x, i) => x + p.mult * s[i]), dash: true }, { key: "LR-", values: m.map((x, i) => x - p.mult * s[i]), dash: true }] }; } },

  { id: "supertrend", fa: "سوپرترند", en: "Supertrend", pane: "main", group: "trend", params: [P("length", "دوره ATR", 10), P("mult", "ضریب", 3, 0.5, 10, 0.1)], calc: (c, p) => { const s = supertrend(c, p.length, p.mult); return { lines: [{ key: "ST up", values: s.line.map((x, i) => (s.dir[i] === 1 ? x : NaN)), color: "#26a69a" }, { key: "ST down", values: s.line.map((x, i) => (s.dir[i] === -1 ? x : NaN)), color: "#ef5350" }] }; } },
  { id: "psar", fa: "سار سهموی", en: "Parabolic SAR", pane: "main", group: "trend", params: [P("step", "گام", 0.02, 0.001, 0.2, 0.001), P("max", "سقف", 0.2, 0.01, 1, 0.01)], calc: (c, p) => ({ lines: [{ key: "SAR", values: psar(c, p.step, p.max), dots: true, color: "#ff9800" }] }) },
  { id: "chandelier", fa: "خروج شمعدانی", en: "Chandelier Exit", pane: "main", group: "trend", params: [P("length", "دوره", 22), P("mult", "ضریب", 3, 0.5, 10, 0.1)], calc: (c, p) => { const a = atr(c, p.length), h = highest(c.map((k) => k.h), p.length), l = lowest(c.map((k) => k.l), p.length); return { lines: [{ key: "CE long", values: h.map((x, i) => x - p.mult * a[i]), color: "#26a69a", dash: true }, { key: "CE short", values: l.map((x, i) => x + p.mult * a[i]), color: "#ef5350", dash: true }] }; } },
  { id: "zigzag", fa: "زیگزاگ", en: "ZigZag", pane: "main", group: "trend", params: [P("pct", "درصد بازگشت", 5, 0.5, 50, 0.5)], calc: (c, p) => one("ZigZag", zigzag(c, p.pct), "#ff9800") },
  { id: "hhll", fa: "بالاترین و پایین‌ترین", en: "Highest/Lowest", pane: "main", group: "trend", params: [P("length", "دوره", 52)], calc: (c, p) => ({ lines: [{ key: `HH ${p.length}`, values: highest(c.map((k) => k.h), p.length), dash: true, color: "#26a69a" }, { key: `LL ${p.length}`, values: lowest(c.map((k) => k.l), p.length), dash: true, color: "#ef5350" }] }) },

  { id: "rsi", fa: "شاخص قدرت نسبی", en: "RSI", pane: "sub", group: "osc", params: [len], calc: (c, p) => ({ lines: [{ key: `RSI ${p.length}`, values: rsiFn(src(c), p.length), color: "#7e57c2" }], levels: [30, 70], range: [0, 100] }) },
  { id: "macd", fa: "مکدی", en: "MACD", pane: "sub", group: "osc", params: [P("fast", "سریع", 12), P("slow", "کند", 26), P("signal", "سیگنال", 9)], calc: (c, p) => { const m = macdFn(src(c), p.fast, p.slow, p.signal); return { lines: [{ key: "Hist", values: m.hist, hist: true }, { key: `MACD ${p.fast} ${p.slow} ${p.signal}`, values: m.line, color: "#2962ff" }, { key: "Signal", values: m.signal, color: "#ff6d00" }], levels: [0] }; } },
  { id: "stoch", fa: "استوکاستیک", en: "Stoch", pane: "sub", group: "osc", params: [P("k", "%K", 14), P("smooth", "هموارسازی", 3), P("d", "%D", 3)], calc: (c, p) => { const s = stoch(c, p.k, p.smooth, p.d); return { lines: [{ key: `%K ${p.k}`, values: s.K, color: "#2962ff" }, { key: "%D", values: s.D, color: "#ff6d00" }], levels: [20, 80], range: [0, 100] }; } },
  { id: "stochrsi", fa: "استوکاستیک RSI", en: "Stoch RSI", pane: "sub", group: "osc", params: [P("rsi", "RSI", 14), P("k", "دوره", 14), P("smooth", "K", 3), P("d", "D", 3)], calc: (c, p) => { const r = rsiFn(src(c), p.rsi); const st = r.findIndex((x) => !Number.isNaN(x)); const K = N(c.length), D = N(c.length); if (st >= 0) { const rr = r.slice(st); const hh = highest(rr, p.k), ll = lowest(rr, p.k); const raw = rr.map((x, i) => (100 * (x - ll[i])) / (hh[i] - ll[i] || 1)); const k = smaN(raw, p.smooth), d = smaN(k, p.d); k.forEach((x, i) => (K[st + i] = x)); d.forEach((x, i) => (D[st + i] = x)); } return { lines: [{ key: "K", values: K, color: "#2962ff" }, { key: "D", values: D, color: "#ff6d00" }], levels: [20, 80], range: [0, 100] }; } },
  { id: "cci", fa: "شاخص کانال کالا", en: "CCI", pane: "sub", group: "osc", params: [P("length", "دوره", 20)], calc: (c, p) => { const tp = hlc3(c), m = sma(tp, p.length); const out = N(c.length); for (let i = p.length - 1; i < c.length; i++) { let md = 0; for (let j = i - p.length + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= p.length; out[i] = (tp[i] - m[i]) / (0.015 * md || 1); } return { lines: [{ key: `CCI ${p.length}`, values: out, color: "#26a69a" }], levels: [-100, 100] }; } },
  { id: "willr", fa: "ویلیامز ‎%R", en: "Williams %R", pane: "sub", group: "osc", params: [len], calc: (c, p) => { const h = highest(c.map((k) => k.h), p.length), l = lowest(c.map((k) => k.l), p.length); return { lines: [{ key: `%R ${p.length}`, values: c.map((k, i) => (-100 * (h[i] - k.c)) / (h[i] - l[i] || 1)), color: "#7e57c2" }], levels: [-80, -20], range: [-100, 0] }; } },
  { id: "mfi", fa: "شاخص جریان پول", en: "MFI", pane: "sub", group: "volume", params: [len], calc: (c, p) => { const tp = hlc3(c); const pos = tp.map((x, i) => (i && x > tp[i - 1] ? x * c[i].v : 0)), neg = tp.map((x, i) => (i && x < tp[i - 1] ? x * c[i].v : 0)); const ps = sum(pos, p.length), ns = sum(neg, p.length); return { lines: [{ key: `MFI ${p.length}`, values: ps.map((x, i) => (ns[i] ? 100 - 100 / (1 + x / ns[i]) : 100)), color: "#ab47bc" }], levels: [20, 80], range: [0, 100] }; } },
  { id: "roc", fa: "نرخ تغییر", en: "ROC", pane: "sub", group: "osc", params: [P("length", "دوره", 9)], calc: (c, p) => ({ lines: [{ key: `ROC ${p.length}`, values: src(c).map((x, i, a) => (i >= p.length ? (100 * (x - a[i - p.length])) / a[i - p.length] : NaN)), color: "#2962ff" }], levels: [0] }) },
  { id: "mom", fa: "مومنتوم", en: "Momentum", pane: "sub", group: "osc", params: [P("length", "دوره", 10)], calc: (c, p) => ({ lines: [{ key: `MOM ${p.length}`, values: change(src(c), p.length), color: "#2962ff" }], levels: [0] }) },
  { id: "trix", fa: "تریکس", en: "TRIX", pane: "sub", group: "osc", params: [P("length", "دوره", 18)], calc: (c, p) => { const e3 = emaN(emaN(ema(src(c).map(Math.log), p.length), p.length), p.length); return { lines: [{ key: `TRIX ${p.length}`, values: e3.map((x, i) => (i ? 10000 * (x - e3[i - 1]) : NaN)), color: "#ef5350" }], levels: [0] }; } },
  { id: "cmo", fa: "نوسانگر مومنتوم چاند", en: "CMO", pane: "sub", group: "osc", params: [P("length", "دوره", 9)], calc: (c, p) => { const d = change(src(c)); const u = sum(d.map((x) => (x > 0 ? x : 0)), p.length), w = sum(d.map((x) => (x < 0 ? -x : 0)), p.length); return { lines: [{ key: `CMO ${p.length}`, values: u.map((x, i) => (100 * (x - w[i])) / (x + w[i] || 1)), color: "#2962ff" }], levels: [-50, 0, 50], range: [-100, 100] }; } },
  { id: "uo", fa: "نوسانگر نهایی", en: "Ultimate Osc", pane: "sub", group: "osc", params: [P("a", "کوتاه", 7), P("b", "میانی", 14), P("cc", "بلند", 28)], calc: (c, p) => { const bp = c.map((k, i) => k.c - Math.min(k.l, i ? c[i - 1].c : k.l)), tr = trueRange(c); const av = (n: number) => { const a = sum(bp, n), b = sum(tr, n); return a.map((x, i) => x / (b[i] || 1)); }; const A = av(p.a), B = av(p.b), C = av(p.cc); return { lines: [{ key: "UO", values: A.map((x, i) => (100 * (4 * x + 2 * B[i] + C[i])) / 7), color: "#ef5350" }], levels: [30, 70], range: [0, 100] }; } },
  { id: "ao", fa: "نوسانگر شگفت‌انگیز", en: "Awesome Osc", pane: "sub", group: "osc", params: [], calc: (c) => { const m = hl2(c); const a = sma(m, 5), b = sma(m, 34); return { lines: [{ key: "AO", values: a.map((x, i) => x - b[i]), hist: true }], levels: [0] }; } },
  { id: "ppo", fa: "نوسانگر درصدی قیمت", en: "PPO", pane: "sub", group: "osc", params: [P("fast", "سریع", 12), P("slow", "کند", 26), P("signal", "سیگنال", 9)], calc: (c, p) => { const f = ema(src(c), p.fast), s = ema(src(c), p.slow); const l = f.map((x, i) => (100 * (x - s[i])) / s[i]); const sg = emaN(l, p.signal); return { lines: [{ key: "Hist", values: l.map((x, i) => x - sg[i]), hist: true }, { key: "PPO", values: l, color: "#2962ff" }, { key: "Signal", values: sg, color: "#ff6d00" }], levels: [0] }; } },
  { id: "dpo", fa: "نوسانگر بدون روند", en: "DPO", pane: "sub", group: "osc", params: [P("length", "دوره", 21)], calc: (c, p) => { const m = sma(src(c), p.length); const k = Math.floor(p.length / 2) + 1; return { lines: [{ key: `DPO ${p.length}`, values: src(c).map((x, i) => (i >= k ? c[i - k].c - m[i] : NaN)), color: "#26a69a" }], levels: [0] }; } },
  { id: "kst", fa: "شاخص KST", en: "KST", pane: "sub", group: "osc", params: [], calc: (c) => { const r = (n: number) => src(c).map((x, i, a) => (i >= n ? (100 * (x - a[i - n])) / a[i - n] : NaN)); const k = smaN(r(10), 10).map((x, i) => x + 2 * smaN(r(15), 10)[i] + 3 * smaN(r(20), 10)[i] + 4 * smaN(r(30), 15)[i]); return { lines: [{ key: "KST", values: k, color: "#26a69a" }, { key: "Signal", values: smaN(k, 9), color: "#ef5350" }], levels: [0] }; } },
  { id: "coppock", fa: "منحنی کاپاک", en: "Coppock", pane: "sub", group: "osc", params: [P("length", "WMA", 10)], calc: (c, p) => { const r = (n: number) => src(c).map((x, i, a) => (i >= n ? (100 * (x - a[i - n])) / a[i - n] : NaN)); const s = r(14).map((x, i) => x + r(11)[i]); const st = s.findIndex((x) => !Number.isNaN(x)); const out = N(c.length); if (st >= 0) wma(s.slice(st), p.length).forEach((x, i) => (out[st + i] = x)); return { lines: [{ key: "Coppock", values: out, hist: true }], levels: [0] }; } },
  { id: "fisher", fa: "تبدیل فیشر", en: "Fisher", pane: "sub", group: "osc", params: [P("length", "دوره", 9)], calc: (c, p) => { const m = hl2(c), h = highest(m, p.length), l = lowest(m, p.length); const out = N(c.length); let v = 0, f = 0; for (let i = p.length - 1; i < c.length; i++) { v = 0.66 * ((m[i] - l[i]) / (h[i] - l[i] || 1) - 0.5) + 0.67 * v; v = Math.max(-0.999, Math.min(0.999, v)); f = 0.5 * Math.log((1 + v) / (1 - v)) + 0.5 * f; out[i] = f; } return { lines: [{ key: "Fisher", values: out, color: "#2962ff" }, { key: "Trigger", values: out.map((_, i) => (i ? out[i - 1] : NaN)), color: "#ff6d00" }], levels: [0] }; } },
  { id: "elder", fa: "قدرت گاوها و خرس‌ها", en: "Elder Ray", pane: "sub", group: "osc", params: [P("length", "دوره", 13)], calc: (c, p) => { const e = ema(src(c), p.length); return { lines: [{ key: "Bull", values: c.map((k, i) => k.h - e[i]), color: "#26a69a" }, { key: "Bear", values: c.map((k, i) => k.l - e[i]), color: "#ef5350" }], levels: [0] }; } },
  { id: "bbp", fa: "‎%B بولینگر", en: "BB %B", pane: "sub", group: "osc", params: [P("length", "دوره", 20), P("mult", "ضریب", 2, 0.5, 5, 0.1)], calc: (c, p) => { const b = bollinger(src(c), p.length, p.mult); return { lines: [{ key: "%B", values: src(c).map((x, i) => (x - b.lo[i]) / (b.up[i] - b.lo[i] || 1)), color: "#26a69a" }], levels: [0, 1] }; } },

  { id: "adx", fa: "شاخص جهت‌دار میانگین", en: "ADX/DMI", pane: "sub", group: "trend", params: [len], calc: (c, p) => { const d = dmi(c, p.length); return { lines: [{ key: `ADX ${p.length}`, values: d.adx, color: "#ff9800" }, { key: "+DI", values: d.pdi, color: "#26a69a" }, { key: "-DI", values: d.mdi, color: "#ef5350" }], levels: [20, 25] }; } },
  { id: "aroon", fa: "آرون", en: "Aroon", pane: "sub", group: "trend", params: [P("length", "دوره", 25)], calc: (c, p) => { const n = p.length; const up = N(c.length), dn = N(c.length); for (let i = n; i < c.length; i++) { let hi = i, lo = i; for (let j = i - n; j <= i; j++) { if (c[j].h >= c[hi].h) hi = j; if (c[j].l <= c[lo].l) lo = j; } up[i] = (100 * (n - (i - hi))) / n; dn[i] = (100 * (n - (i - lo))) / n; } return { lines: [{ key: "Aroon Up", values: up, color: "#26a69a" }, { key: "Aroon Down", values: dn, color: "#ef5350" }], range: [0, 100] }; } },
  { id: "vortex", fa: "ورتکس", en: "Vortex", pane: "sub", group: "trend", params: [len], calc: (c, p) => { const vp = c.map((k, i) => (i ? Math.abs(k.h - c[i - 1].l) : NaN)), vm = c.map((k, i) => (i ? Math.abs(k.l - c[i - 1].h) : NaN)); const tr = sum(trueRange(c), p.length), a = sum(vp.map((x) => x || 0), p.length), b = sum(vm.map((x) => x || 0), p.length); return { lines: [{ key: "VI+", values: a.map((x, i) => x / tr[i]), color: "#26a69a" }, { key: "VI-", values: b.map((x, i) => x / tr[i]), color: "#ef5350" }], levels: [1] }; } },
  { id: "chop", fa: "شاخص نوسان بی‌جهت", en: "Choppiness", pane: "sub", group: "trend", params: [len], calc: (c, p) => { const s = sum(trueRange(c), p.length), h = highest(c.map((k) => k.h), p.length), l = lowest(c.map((k) => k.l), p.length); return { lines: [{ key: `CHOP ${p.length}`, values: s.map((x, i) => (100 * Math.log10(x / (h[i] - l[i] || 1))) / Math.log10(p.length)), color: "#2962ff" }], levels: [38.2, 61.8], range: [0, 100] }; } },

  { id: "atr", fa: "میانگین دامنه‌ی واقعی", en: "ATR", pane: "sub", group: "vol", params: [len], calc: (c, p) => one(`ATR ${p.length}`, atr(c, p.length), "#ef5350") },
  { id: "natr", fa: "ATR درصدی", en: "NATR", pane: "sub", group: "vol", params: [len], calc: (c, p) => one(`NATR ${p.length}`, atr(c, p.length).map((x, i) => (100 * x) / c[i].c), "#ef5350") },
  { id: "stdev", fa: "انحراف معیار", en: "StdDev", pane: "sub", group: "vol", params: [P("length", "دوره", 20)], calc: (c, p) => one(`SD ${p.length}`, stdev(src(c), p.length), "#2962ff") },
  { id: "hv", fa: "نوسان تاریخی (سالانه)", en: "Hist. Volatility", pane: "sub", group: "vol", params: [P("length", "دوره", 20)], calc: (c, p) => { const r = src(c).map((x, i, a) => (i ? Math.log(x / a[i - 1]) : NaN)); const st = 1; const sd = N(c.length); stdev(r.slice(st), p.length).forEach((x, i) => (sd[st + i] = x)); const daily = c.length > 1 && c[1].t - c[0].t >= 86400; const ann = Math.sqrt(daily ? 252 : (365 * 86400) / Math.max(60, c.length > 1 ? c[1].t - c[0].t : 86400)); return one(`HV ${p.length}`, sd.map((x) => 100 * x * ann), "#ff9800"); } },
  { id: "bbw", fa: "پهنای بولینگر", en: "BB Width", pane: "sub", group: "vol", params: [P("length", "دوره", 20), P("mult", "ضریب", 2, 0.5, 5, 0.1)], calc: (c, p) => { const b = bollinger(src(c), p.length, p.mult); return one("BBW", b.mid.map((m, i) => (100 * (b.up[i] - b.lo[i])) / m), "#26a69a"); } },
  { id: "ulcer", fa: "شاخص زخم", en: "Ulcer Index", pane: "sub", group: "vol", params: [len], calc: (c, p) => { const h = highest(src(c), p.length); const dd = src(c).map((x, i) => (100 * (x - h[i])) / h[i]); const out = dd.map((_, i) => { if (i < 2 * p.length - 2) return NaN; let q = 0; for (let j = i - p.length + 1; j <= i; j++) q += dd[j] * dd[j]; return Math.sqrt(q / p.length); }); return one("Ulcer", out, "#ef5350"); } },

  { id: "vol", fa: "حجم با میانگین", en: "Volume", pane: "sub", group: "volume", params: [P("length", "میانگین", 20)], calc: (c, p) => ({ lines: [{ key: "Vol", values: c.map((k) => (k.c >= k.o ? k.v : -k.v)), hist: true }, { key: `MA ${p.length}`, values: sma(c.map((k) => k.v), p.length), color: "#ff9800" }] }) },
  { id: "obv", fa: "حجم تعادلی", en: "OBV", pane: "sub", group: "volume", params: [], calc: (c) => { let s = 0; return one("OBV", c.map((k, i) => (s += i ? Math.sign(k.c - c[i - 1].c) * k.v : 0)), "#2962ff"); } },
  { id: "ad", fa: "انباشت و توزیع", en: "A/D", pane: "sub", group: "volume", params: [], calc: (c) => { let s = 0; return one("A/D", c.map((k) => (s += (((k.c - k.l) - (k.h - k.c)) / (k.h - k.l || 1)) * k.v)), "#26a69a"); } },
  { id: "cmf", fa: "جریان پول چایکین", en: "CMF", pane: "sub", group: "volume", params: [P("length", "دوره", 20)], calc: (c, p) => { const mfv = c.map((k) => (((k.c - k.l) - (k.h - k.c)) / (k.h - k.l || 1)) * k.v); const a = sum(mfv, p.length), b = sum(c.map((k) => k.v), p.length); return { lines: [{ key: `CMF ${p.length}`, values: a.map((x, i) => x / (b[i] || 1)), hist: true }], levels: [0] }; } },
  { id: "cho", fa: "نوسانگر چایکین", en: "Chaikin Osc", pane: "sub", group: "volume", params: [P("fast", "سریع", 3), P("slow", "کند", 10)], calc: (c, p) => { let s = 0; const ad = c.map((k) => (s += (((k.c - k.l) - (k.h - k.c)) / (k.h - k.l || 1)) * k.v)); const f = ema(ad, p.fast), sl = ema(ad, p.slow); return { lines: [{ key: "CHO", values: f.map((x, i) => x - sl[i]), color: "#ef5350" }], levels: [0] }; } },
  { id: "efi", fa: "شاخص نیرو", en: "Force Index", pane: "sub", group: "volume", params: [P("length", "دوره", 13)], calc: (c, p) => ({ lines: [{ key: `EFI ${p.length}`, values: emaN(c.map((k, i) => (i ? (k.c - c[i - 1].c) * k.v : NaN)), p.length), color: "#ef5350" }], levels: [0] }) },
  { id: "eom", fa: "سهولت حرکت", en: "Ease of Movement", pane: "sub", group: "volume", params: [len], calc: (c, p) => ({ lines: [{ key: `EOM ${p.length}`, values: smaN(c.map((k, i) => (i ? ((((k.h + k.l) / 2 - (c[i - 1].h + c[i - 1].l) / 2) * (k.h - k.l)) / (k.v || 1)) * 1e4 : NaN)), p.length), color: "#26a69a" }], levels: [0] }) },
  { id: "pvt", fa: "روند قیمت و حجم", en: "PVT", pane: "sub", group: "volume", params: [], calc: (c) => { let s = 0; return one("PVT", c.map((k, i) => (s += i ? ((k.c - c[i - 1].c) / c[i - 1].c) * k.v : 0)), "#2962ff"); } },
  { id: "vo", fa: "نوسانگر حجم", en: "Volume Osc", pane: "sub", group: "volume", params: [P("fast", "سریع", 5), P("slow", "کند", 10)], calc: (c, p) => { const v = c.map((k) => k.v); const f = ema(v, p.fast), s = ema(v, p.slow); return { lines: [{ key: "VO", values: f.map((x, i) => (100 * (x - s[i])) / s[i]), color: "#2962ff" }], levels: [0] }; } },
  { id: "rvol", fa: "حجم نسبی", en: "Relative Volume", pane: "sub", group: "volume", params: [P("length", "دوره", 20)], calc: (c, p) => { const m = sma(c.map((k) => k.v), p.length); return { lines: [{ key: "RVOL", values: c.map((k, i) => k.v / (m[i - 1] || NaN)), hist: true }], levels: [1, 2] }; } },
];
export const byId = new Map(LIBRARY.map((x) => [x.id, x]));
export const defaults = (ind: Indicator) => Object.fromEntries(ind.params.map((p) => [p.key, p.def]));
export function compute(id: string, c: Candle[], params?: Record<string, number>): Output | null {
  const ind = byId.get(id); if (!ind) return null;
  const p = { ...defaults(ind), ...(params ?? {}) };
  for (const d of ind.params) { const v = Number(p[d.key]); p[d.key] = Number.isFinite(v) ? Math.max(d.min ?? -Infinity, Math.min(d.max ?? Infinity, v)) : d.def; }
  try { return ind.calc(c, p); } catch { return null; }
}
