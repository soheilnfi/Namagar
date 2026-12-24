// Market structure the way price-action traders mark it by hand: swing breaks (BOS, CHoCH), order blocks,
// fair value gaps and liquidity sweeps. Rules are fixed and stated here; the output describes what price did.
import type { Candle } from "../market/types";

export type Swing = { i: number; p: number; high: boolean };
/** Swing highs and lows: a bar whose high (low) is the extreme of `n` bars on each side. Known only `n` bars later. */
export function swings(c: Candle[], n = 5): Swing[] {
  const out: Swing[] = [];
  for (let i = n; i < c.length - n; i++) {
    let hi = true, lo = true;
    for (let k = i - n; k <= i + n && (hi || lo); k++) { if (k === i) continue; if (c[k].h > c[i].h || (c[k].h === c[i].h && k < i)) hi = false; if (c[k].l < c[i].l || (c[k].l === c[i].l && k < i)) lo = false; }
    if (hi) out.push({ i, p: c[i].h, high: true }); if (lo) out.push({ i, p: c[i].l, high: false });
  }
  return out;
}

export type Break = { /** bar that closed beyond the swing */ i: number; /** the swing that was broken */ from: number; p: number; up: boolean; /** against the prevailing direction: change of character */ choch: boolean };
/** A close beyond the latest confirmed swing high (low) breaks structure. The first break against the current direction is a CHoCH, the rest are BOS. */
export function structure(c: Candle[], sw: Swing[], n = 5): Break[] {
  const out: Break[] = []; let hi: Swing | null = null, lo: Swing | null = null, dir = 0, k = 0;
  for (let i = 0; i < c.length; i++) {
    while (k < sw.length && sw[k].i + n <= i) { if (sw[k].high) hi = sw[k]; else lo = sw[k]; k++; } // a swing counts once it is confirmed
    if (hi && c[i].c > hi.p) { out.push({ i, from: hi.i, p: hi.p, up: true, choch: dir === -1 }); dir = 1; hi = null; }
    else if (lo && c[i].c < lo.p) { out.push({ i, from: lo.i, p: lo.p, up: false, choch: dir === 1 }); dir = -1; lo = null; }
  }
  return out;
}

export type Box = { /** first bar of the zone */ i: number; top: number; bottom: number; bull: boolean; /** bar where price came back into it (null: untouched) */ touched: number | null; /** bar that closed through it (null: still standing) */ broken: number | null };
const settle = (c: Candle[], b: Box, start: number) => {
  for (let i = start; i < c.length; i++) {
    if (b.touched == null && (b.bull ? c[i].l <= b.top : c[i].h >= b.bottom)) b.touched = i;
    if (b.bull ? c[i].c < b.bottom : c[i].c > b.top) { b.broken = i; break; }
  }
  return b;
};
/** Order block: the last opposite candle before the move that broke structure. Bullish blocks come from upward breaks. */
export function orderBlocks(c: Candle[], breaks: Break[]): Box[] {
  const out: Box[] = []; const seen = new Set<number>();
  for (const b of breaks) {
    // where the breaking move started: the extreme between the broken swing and the break
    let o = b.from; for (let i = b.from; i <= b.i; i++) if (b.up ? c[i].l < c[o].l : c[i].h > c[o].h) o = i;
    let k = -1; for (let i = o; i >= Math.max(0, o - 8); i--) if (b.up ? c[i].c < c[i].o : c[i].c > c[i].o) { k = i; break; }
    if (k < 0 || seen.has(k)) continue; seen.add(k);
    out.push(settle(c, { i: k, top: c[k].h, bottom: c[k].l, bull: b.up, touched: null, broken: null }, b.i + 1));
  }
  return out;
}
const atr = (c: Candle[], n = 14) => { const out: number[] = []; let a = 0; c.forEach((x, i) => { const tr = i ? Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c)) : x.h - x.l; a = i < n ? (a * i + tr) / (i + 1) : (a * (n - 1) + tr) / n; out.push(a); }); return out; };
/** Fair value gap: three candles where the first and the third do not overlap. Gaps smaller than `minAtr` of the average range are ignored. `broken` is the bar that filled it completely. */
export function fairValueGaps(c: Candle[], minAtr = 0.3): Box[] {
  const a = atr(c); const out: Box[] = [];
  for (let i = 2; i < c.length; i++) {
    const up = c[i].l > c[i - 2].h, down = c[i].h < c[i - 2].l; if (!up && !down) continue;
    const top = up ? c[i].l : c[i - 2].l, bottom = up ? c[i - 2].h : c[i].h; if (top - bottom < minAtr * a[i]) continue;
    const b: Box = { i: i - 1, top, bottom, bull: up, touched: null, broken: null };
    for (let k = i + 1; k < c.length; k++) { if (b.touched == null && (up ? c[k].l < top : c[k].h > bottom)) b.touched = k; if (up ? c[k].l <= bottom : c[k].h >= top) { b.broken = k; break; } }
    out.push(b);
  }
  return out;
}
export type Sweep = { i: number; /** the swing whose stops were taken */ from: number; p: number; /** took the highs (buy-side liquidity) and closed back below */ high: boolean };
/** Liquidity sweep: a bar trades beyond a confirmed swing but closes back inside. Each swing is counted once. */
export function sweeps(c: Candle[], sw: Swing[], n = 5): Sweep[] {
  const out: Sweep[] = []; const live: Swing[] = []; let k = 0;
  for (let i = 0; i < c.length; i++) {
    while (k < sw.length && sw[k].i + n <= i) live.push(sw[k++]);
    for (let j = live.length - 1; j >= 0; j--) {
      const s = live[j];
      if (s.high ? c[i].h > s.p : c[i].l < s.p) { if (s.high ? c[i].c < s.p : c[i].c > s.p) out.push({ i, from: s.i, p: s.p, high: s.high }); live.splice(j, 1); }
    }
    if (live.length > 40) live.splice(0, live.length - 40);
  }
  return out;
}
export function marketStructure(c: Candle[], n = 5) {
  const sw = swings(c, n); const breaks = structure(c, sw, n);
  return { swings: sw, breaks, blocks: orderBlocks(c, breaks), gaps: fairValueGaps(c), sweeps: sweeps(c, sw, n) };
}
