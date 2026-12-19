// Chart-type transforms. Time-based types keep one bar per candle; the price-only types (renko, kagi,
// line break, point & figure, range bars) build new bars from closes and keep the source bar's time.
import type { Candle } from "../market/types";
import { atr } from "./library";

export type ChartType = "candles" | "hollow" | "bars" | "line" | "stepline" | "area" | "baseline" | "hilo" | "heikin" | "columns" | "renko" | "kagi" | "linebreak" | "pnf" | "range";
export const TYPE_FA: Record<ChartType, string> = {
  candles: "شمعی", hollow: "شمعی توخالی", bars: "میله‌ای", line: "خطی", stepline: "خط پله‌ای", area: "ناحیه‌ای", baseline: "خط پایه", hilo: "بالا-پایین",
  heikin: "هیکن‌آشی", columns: "ستونی", renko: "رنکو", kagi: "کاگی", linebreak: "شکست سه‌خطی", pnf: "نقطه و شکل", range: "رنج‌بار",
};
export const NON_TIME: ChartType[] = ["renko", "kagi", "linebreak", "pnf", "range"];
/** A transformed bar. dir is used by kagi (+1 yang/thick, -1 yin/thin) and pnf (+1 X column, -1 O column). */
export type TBar = Candle & { dir?: number; box?: number };

/** Box size: ATR(14) of the source, rounded to 2 significant digits, unless given. */
export function autoBox(c: Candle[], box?: number) {
  if (box && box > 0) return box;
  const a = atr(c, 14).filter((x) => !Number.isNaN(x)).at(-1) ?? (c.at(-1)?.c ?? 1) * 0.01;
  const m = 10 ** Math.floor(Math.log10(a)); return Math.round(a / m * 10) / 10 * m || 1;
}

export function heikin(c: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (const k of c) { const p = out[out.length - 1]; const cl = (k.o + k.h + k.l + k.c) / 4; const o = p ? (p.o + p.c) / 2 : (k.o + k.c) / 2; out.push({ t: k.t, o, c: cl, h: Math.max(k.h, o, cl), l: Math.min(k.l, o, cl), v: k.v }); }
  return out;
}

export function renko(c: Candle[], box: number): TBar[] {
  const out: TBar[] = []; if (!c.length) return out;
  let base = Math.round(c[0].c / box) * box; let dir = 0; let vol = 0;
  for (const k of c) {
    vol += k.v;
    for (;;) {
      if (k.c >= base + box * (dir === -1 ? 2 : 1)) { const o = dir === -1 ? base + box : base; out.push({ t: k.t, o, c: o + box, h: o + box, l: o, v: vol }); base = o + box; dir = 1; vol = 0; }
      else if (k.c <= base - box * (dir === 1 ? 2 : 1)) { const o = dir === 1 ? base - box : base; out.push({ t: k.t, o, c: o - box, h: o, l: o - box, v: vol }); base = o - box; dir = -1; vol = 0; }
      else break;
    }
  }
  return out;
}

export function lineBreak(c: Candle[], lines = 3): TBar[] {
  const out: TBar[] = []; if (!c.length) return out; let vol = 0;
  out.push({ t: c[0].t, o: c[0].o, c: c[0].c, h: Math.max(c[0].o, c[0].c), l: Math.min(c[0].o, c[0].c), v: c[0].v });
  for (const k of c.slice(1)) {
    vol += k.v; const last = out[out.length - 1]; const up = last.c >= last.o; const recent = out.slice(-lines);
    const hi = Math.max(...recent.map((b) => Math.max(b.o, b.c))), lo = Math.min(...recent.map((b) => Math.min(b.o, b.c)));
    if (up ? k.c > last.c || k.c < lo : k.c < last.c || k.c > hi) {
      const cont = up ? k.c > last.c : k.c < last.c; const o = cont ? last.c : last.o;
      out.push({ t: k.t, o, c: k.c, h: Math.max(o, k.c), l: Math.min(o, k.c), v: vol }); vol = 0;
    }
  }
  return out;
}

/** Kagi with a reversal amount: each bar is a vertical segment; dir +1 thick (yang) / -1 thin (yin). */
export function kagi(c: Candle[], rev: number): TBar[] {
  const out: TBar[] = []; if (c.length < 2) return out;
  let start = c[0].c, end = c[0].c, up = c[1].c >= c[0].c, vol = 0;
  let prevHigh = Infinity, prevLow = -Infinity, thick = up; let t = c[0].t;
  for (const k of c) {
    vol += k.v;
    if (up ? k.c > end : k.c < end) { end = k.c; t = k.t; }
    else if (up ? end - k.c >= rev : k.c - end >= rev) {
      if (up && end > prevHigh) thick = true; if (!up && end < prevLow) thick = false;
      out.push({ t, o: start, c: end, h: Math.max(start, end), l: Math.min(start, end), v: vol, dir: thick ? 1 : -1 }); vol = 0;
      if (up) prevHigh = end; else prevLow = end;
      start = end; end = k.c; up = !up; t = k.t;
    }
  }
  if (up && end > prevHigh) thick = true; if (!up && end < prevLow) thick = false;
  out.push({ t, o: start, c: end, h: Math.max(start, end), l: Math.min(start, end), v: vol, dir: thick ? 1 : -1 });
  return out;
}

/** Point & figure, close-only, 3-box reversal. Each bar is a column from l to h; dir +1 X, -1 O. */
export function pnf(c: Candle[], box: number, rev = 3): TBar[] {
  const out: TBar[] = []; if (!c.length) return out;
  const fl = (p: number) => Math.floor(p / box) * box;
  let dir = 0, hi = fl(c[0].c), lo = hi, vol = 0, t = c[0].t;
  for (const k of c) {
    vol += k.v; const p = k.c;
    if (dir >= 0) {
      if (p >= hi + box) { hi = fl(p); t = k.t; if (dir === 0) dir = 1; }
      else if (dir === 1 && p <= hi - rev * box) { out.push({ t, o: lo, c: hi, h: hi, l: lo, v: vol, dir: 1, box }); vol = 0; dir = -1; hi = hi - box; lo = fl(p) + (p % box ? box : 0); t = k.t; continue; }
      else if (dir === 0 && p <= lo - box) { dir = -1; lo = fl(p) + (p % box ? box : 0); t = k.t; }
    }
    if (dir === -1) {
      if (p <= lo - box) { lo = fl(p) + (p % box ? box : 0); t = k.t; }
      else if (p >= lo + rev * box) { out.push({ t, o: hi, c: lo, h: hi, l: lo, v: vol, dir: -1, box }); vol = 0; dir = 1; lo = lo + box; hi = fl(p); t = k.t; }
    }
  }
  out.push({ t, o: dir === -1 ? hi : lo, c: dir === -1 ? lo : hi, h: Math.max(hi, lo), l: Math.min(hi, lo), v: vol, dir: dir || 1, box });
  return out;
}

/** Range bars from closes and highs/lows: every bar spans exactly `range`. */
export function rangeBars(c: Candle[], range: number): TBar[] {
  const out: TBar[] = []; if (!c.length) return out;
  let o = c[0].o, h = o, l = o, vol = 0;
  for (const k of c) {
    vol += k.v;
    // walk the bar's likely path: open → nearer extreme → farther extreme → close
    const path = k.c >= k.o ? [k.l, k.h, k.c] : [k.h, k.l, k.c];
    for (const p of path) {
      for (let guard = 0; guard < 10_000; guard++) {
        if (p > l + range) { const cl = l + range; out.push({ t: k.t, o, h: cl, l, c: cl, v: vol }); vol = 0; o = h = l = cl; }
        else if (p < h - range) { const cl = h - range; out.push({ t: k.t, o, h, l: cl, c: cl, v: vol }); vol = 0; o = h = l = cl; }
        else { h = Math.max(h, p); l = Math.min(l, p); break; }
      }
    }
  }
  out.push({ t: c[c.length - 1].t, o, h, l, c: c[c.length - 1].c, v: vol });
  return out;
}

export function transform(type: ChartType, c: Candle[], box?: number): TBar[] {
  switch (type) {
    case "heikin": return heikin(c);
    case "renko": return renko(c, autoBox(c, box));
    case "linebreak": return lineBreak(c, 3);
    case "kagi": return kagi(c, autoBox(c, box) * 2);
    case "pnf": return pnf(c, autoBox(c, box), 3);
    case "range": return rangeBars(c, autoBox(c, box) * 2);
    default: return c;
  }
}
