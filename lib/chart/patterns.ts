// Pattern detection on OHLC bars: candle patterns, RSI divergence, support/resistance zones, automatic trendlines,
// and classic chart patterns (double top/bottom, head and shoulders). Every hit carries a confidence 0..1 so the
// UI can say how sure it is: these are mechanical rules, never a recommendation.
import type { Candle } from "../market/types";
import { compute, atr } from "./library";

export type Hit = { i: number; kind: string; fa: string; bull: boolean | null; conf: number };
export type Zone = { p: number; touches: number; kind: "support" | "resistance"; conf: number };
export type TrendLine = { i1: number; p1: number; i2: number; p2: number; kind: "support" | "resistance"; touches: number };
export type Divergence = { i1: number; i2: number; bull: boolean; kind: "regular" | "hidden" };

const body = (k: Candle) => Math.abs(k.c - k.o);
const range = (k: Candle) => k.h - k.l || 1e-12;
const upper = (k: Candle) => k.h - Math.max(k.o, k.c);
const lower = (k: Candle) => Math.min(k.o, k.c) - k.l;
const bullC = (k: Candle) => k.c > k.o;
const bearC = (k: Candle) => k.c < k.o;

/** Short-term trend before bar i: slope sign of closes over n bars. */
function trend(c: Candle[], i: number, n = 6) { if (i < n) return 0; const d = c[i - 1].c - c[i - n].c; const a = atrAt(c, i); return Math.abs(d) < a * 0.5 ? 0 : Math.sign(d); }
const atrCache = new WeakMap<Candle[], number[]>();
function atrAt(c: Candle[], i: number) { let a = atrCache.get(c); if (!a) { a = atr(c, 14); atrCache.set(c, a); } return Number.isNaN(a[i]) ? range(c[i]) : a[i]; }

export function candlePatterns(c: Candle[], from = 0): Hit[] {
  const out: Hit[] = [];
  for (let i = Math.max(2, from); i < c.length; i++) {
    const k = c[i], p = c[i - 1], pp = c[i - 2]; const t = trend(c, i); const a = atrAt(c, i);
    const push = (kind: string, fa: string, bull: boolean | null, conf: number) => out.push({ i, kind, fa, bull, conf: Math.max(0, Math.min(1, conf)) });
    // doji: tiny body
    if (body(k) <= range(k) * 0.08 && range(k) > a * 0.3) push("doji", "دوجی", null, 0.4);
    // hammer / hanging man / shooting star / inverted hammer
    if (lower(k) >= body(k) * 2.2 && upper(k) <= body(k) * 0.6 && body(k) > 0) {
      if (t < 0) push("hammer", "چکش", true, 0.55 + (t < 0 ? 0.1 : 0)); else if (t > 0) push("hanging", "مرد آویزان", false, 0.5);
    }
    if (upper(k) >= body(k) * 2.2 && lower(k) <= body(k) * 0.6 && body(k) > 0) {
      if (t > 0) push("shooting", "ستاره‌ی دنباله‌دار", false, 0.6); else if (t < 0) push("invhammer", "چکش معکوس", true, 0.45);
    }
    // engulfing
    if (bullC(k) && bearC(p) && k.c >= p.o && k.o <= p.c && body(k) > body(p) * 1.05 && t <= 0) push("bull_engulf", "پوشای صعودی", true, 0.6 + Math.min(0.2, body(k) / a / 10));
    if (bearC(k) && bullC(p) && k.o >= p.c && k.c <= p.o && body(k) > body(p) * 1.05 && t >= 0) push("bear_engulf", "پوشای نزولی", false, 0.6 + Math.min(0.2, body(k) / a / 10));
    // harami
    if (body(p) > a * 0.6 && Math.max(k.o, k.c) < Math.max(p.o, p.c) && Math.min(k.o, k.c) > Math.min(p.o, p.c) && body(k) < body(p) * 0.5) push(bearC(p) ? "bull_harami" : "bear_harami", bearC(p) ? "هارامی صعودی" : "هارامی نزولی", bearC(p), 0.45);
    // piercing / dark cloud
    if (bearC(p) && bullC(k) && body(p) > a * 0.5 && k.o < p.c && k.c > (p.o + p.c) / 2 && k.c < p.o) push("piercing", "نفوذی", true, 0.55);
    if (bullC(p) && bearC(k) && body(p) > a * 0.5 && k.o > p.c && k.c < (p.o + p.c) / 2 && k.c > p.o) push("darkcloud", "ابر سیاه", false, 0.55);
    // morning / evening star
    if (bearC(pp) && body(pp) > a * 0.6 && body(p) < body(pp) * 0.35 && bullC(k) && k.c > (pp.o + pp.c) / 2) push("morning", "ستاره‌ی صبحگاهی", true, 0.65);
    if (bullC(pp) && body(pp) > a * 0.6 && body(p) < body(pp) * 0.35 && bearC(k) && k.c < (pp.o + pp.c) / 2) push("evening", "ستاره‌ی شامگاهی", false, 0.65);
    // three soldiers / crows
    if ([pp, p, k].every(bullC) && p.c > pp.c && k.c > p.c && [pp, p, k].every((x) => body(x) > range(x) * 0.55)) push("soldiers", "سه سرباز سفید", true, 0.6);
    if ([pp, p, k].every(bearC) && p.c < pp.c && k.c < p.c && [pp, p, k].every((x) => body(x) > range(x) * 0.55)) push("crows", "سه کلاغ سیاه", false, 0.6);
    // marubozu
    if (body(k) > range(k) * 0.92 && body(k) > a * 1.2) push(bullC(k) ? "marubozu_bull" : "marubozu_bear", bullC(k) ? "ماروبوزوی صعودی" : "ماروبوزوی نزولی", bullC(k), 0.45);
  }
  return out;
}

/** Swing highs/lows: bar is the extreme of `n` bars on each side. */
export function pivots(c: Candle[], n = 5) {
  const hi: number[] = [], lo: number[] = [];
  for (let i = n; i < c.length - n; i++) {
    let isH = true, isL = true;
    for (let j = i - n; j <= i + n; j++) { if (j === i) continue; if (c[j].h > c[i].h) isH = false; if (c[j].l < c[i].l) isL = false; }
    if (isH) hi.push(i); if (isL) lo.push(i);
  }
  return { hi, lo };
}

/** Cluster swing points into horizontal zones; stronger with more touches and recency. */
export function zones(c: Candle[], max = 6): Zone[] {
  if (c.length < 30) return [];
  const { hi, lo } = pivots(c, 4); const a = atrAt(c, c.length - 1) || 1; const tol = a * 0.6; const last = c[c.length - 1].c;
  const pts = [...hi.map((i) => ({ p: c[i].h, i })), ...lo.map((i) => ({ p: c[i].l, i }))].sort((x, y) => x.p - y.p);
  const groups: { p: number; n: number; rec: number }[] = [];
  for (const x of pts) {
    const g = groups.find((g) => Math.abs(g.p - x.p) <= tol);
    if (g) { g.p = (g.p * g.n + x.p) / (g.n + 1); g.n++; g.rec = Math.max(g.rec, x.i); } else groups.push({ p: x.p, n: 1, rec: x.i });
  }
  return groups.filter((g) => g.n >= 2)
    .map((g) => ({ p: g.p, touches: g.n, kind: (g.p < last ? "support" : "resistance") as Zone["kind"], conf: Math.min(1, 0.25 + g.n * 0.12 + (g.rec / c.length) * 0.25) }))
    .sort((x, y) => y.conf - x.conf).slice(0, max);
}

/** Best recent trendline through swing lows (support) and swing highs (resistance), not violated since. */
export function trendlines(c: Candle[]): TrendLine[] {
  const { hi, lo } = pivots(c, 4); const out: TrendLine[] = []; const a = atrAt(c, c.length - 1) || 1;
  for (const [idx, kind] of [[lo, "support"], [hi, "resistance"]] as const) {
    const recent = idx.slice(-8); let best: TrendLine | null = null;
    for (let x = 0; x < recent.length; x++) for (let y = x + 1; y < recent.length; y++) {
      const i1 = recent[x], i2 = recent[y]; const p1 = kind === "support" ? c[i1].l : c[i1].h, p2 = kind === "support" ? c[i2].l : c[i2].h;
      if (kind === "support" ? p2 <= p1 : p2 >= p1) continue; // rising support, falling resistance
      const slope = (p2 - p1) / (i2 - i1); let ok = true, touches = 0;
      for (let i = i1; i < c.length; i++) {
        const lp = p1 + slope * (i - i1); const v = kind === "support" ? c[i].l : c[i].h;
        if (kind === "support" ? v < lp - a * 0.3 : v > lp + a * 0.3) { ok = false; break; }
        if (Math.abs(v - lp) < a * 0.3) touches++;
      }
      if (ok && touches >= 2 && (!best || touches > best.touches || (touches === best.touches && i2 > best.i2))) best = { i1, p1, i2, p2, kind, touches };
    }
    if (best) out.push(best);
  }
  return out;
}

/** Regular and hidden RSI divergences between consecutive swing points in the last part of the data. */
export function divergences(c: Candle[], len = 14): Divergence[] {
  const rsi = compute("rsi", c, { length: len })?.lines[0].values; if (!rsi) return [];
  const { hi, lo } = pivots(c, 3); const out: Divergence[] = [];
  for (let k = 1; k < lo.length; k++) {
    const a = lo[k - 1], b = lo[k]; if (b - a > 60 || Number.isNaN(rsi[a])) continue;
    if (c[b].l < c[a].l && rsi[b] > rsi[a]) out.push({ i1: a, i2: b, bull: true, kind: "regular" });
    else if (c[b].l > c[a].l && rsi[b] < rsi[a]) out.push({ i1: a, i2: b, bull: true, kind: "hidden" });
  }
  for (let k = 1; k < hi.length; k++) {
    const a = hi[k - 1], b = hi[k]; if (b - a > 60 || Number.isNaN(rsi[a])) continue;
    if (c[b].h > c[a].h && rsi[b] < rsi[a]) out.push({ i1: a, i2: b, bull: false, kind: "regular" });
    else if (c[b].h < c[a].h && rsi[b] > rsi[a]) out.push({ i1: a, i2: b, bull: false, kind: "hidden" });
  }
  return out;
}

/** Double top/bottom and head-and-shoulders from swing points. */
export function chartPatterns(c: Candle[]): Hit[] {
  const { hi, lo } = pivots(c, 4); const out: Hit[] = []; const a = atrAt(c, c.length - 1) || 1;
  for (let k = 1; k < hi.length; k++) {
    const x = hi[k - 1], y = hi[k]; if (y - x < 6 || y - x > 80) continue;
    const between = Math.min(...c.slice(x, y + 1).map((b) => b.l));
    if (Math.abs(c[x].h - c[y].h) < a * 0.8 && Math.min(c[x].h, c[y].h) - between > a * 3) out.push({ i: y, kind: "double_top", fa: "سقف دوقلو", bull: false, conf: 0.5 + Math.min(0.3, (Math.min(c[x].h, c[y].h) - between) / a / 20) });
  }
  for (let k = 1; k < lo.length; k++) {
    const x = lo[k - 1], y = lo[k]; if (y - x < 6 || y - x > 80) continue;
    const between = Math.max(...c.slice(x, y + 1).map((b) => b.h));
    if (Math.abs(c[x].l - c[y].l) < a * 0.8 && between - Math.max(c[x].l, c[y].l) > a * 3) out.push({ i: y, kind: "double_bottom", fa: "کف دوقلو", bull: true, conf: 0.5 + Math.min(0.3, (between - Math.max(c[x].l, c[y].l)) / a / 20) });
  }
  for (let k = 2; k < hi.length; k++) {
    const [l, h, r] = [hi[k - 2], hi[k - 1], hi[k]];
    if (c[h].h > c[l].h + a && c[h].h > c[r].h + a && Math.abs(c[l].h - c[r].h) < a * 1.2 && r - l < 120) out.push({ i: r, kind: "hs", fa: "سر و شانه", bull: false, conf: 0.55 });
  }
  for (let k = 2; k < lo.length; k++) {
    const [l, h, r] = [lo[k - 2], lo[k - 1], lo[k]];
    if (c[h].l < c[l].l - a && c[h].l < c[r].l - a && Math.abs(c[l].l - c[r].l) < a * 1.2 && r - l < 120) out.push({ i: r, kind: "ihs", fa: "سر و شانه‌ی معکوس", bull: true, conf: 0.55 });
  }
  // one label per pattern kind within 10 bars (overlapping swing pairs describe the same formation)
  out.sort((x, y) => x.i - y.i);
  return out.filter((h, k) => !out.slice(0, k).some((o) => o.kind === h.kind && h.i - o.i < 10));
}

/** How often a pattern was followed by a move in its direction over `ahead` bars (honest hit rate on this symbol). */
export function hitRate(c: Candle[], hits: Hit[], ahead = 5) {
  const by = new Map<string, { n: number; ok: number }>();
  for (const h of hits) {
    if (h.bull == null || h.i + ahead >= c.length) continue;
    const r = c[h.i + ahead].c / c[h.i].c - 1; const s = by.get(h.kind) ?? { n: 0, ok: 0 }; s.n++; if (h.bull ? r > 0 : r < 0) s.ok++; by.set(h.kind, s);
  }
  return by;
}
