// Order flow for symbols priced on Binance: footprint (volume bought and sold at each price of a bar),
// and the order book as a depth curve and as a heat map over time.
//
// Footprint source: finer klines, each carrying its taker-buy volume. A sub-bar's volume is spread evenly over
// the price rows between its low and high. With one-second klines (chart timeframes up to five minutes) this is
// close to trade-by-trade; on higher timeframes it is an estimate, and the page says so.
import type { Timeframe } from "./types";
import { TF_SECONDS } from "./types";
import { flowBars, flowOf, type FlowBar } from "./derivatives";
import { niceStep } from "../chart/profile";

/** Finer interval a chart timeframe is rebuilt from, and its length in seconds. */
export const SUB: Record<Timeframe, [string, number]> = {
  "1m": ["1s", 1], "3m": ["1s", 1], "5m": ["1s", 1], "15m": ["1m", 60], "30m": ["1m", 60], "1h": ["1m", 60], "2h": ["1m", 60],
  "4h": ["5m", 300], "6h": ["5m", 300], "12h": ["5m", 300], "1D": ["15m", 900], "1W": ["1h", 3600], "1M": ["4h", 14400],
};
const MAX_SUB = 6000; // six requests of a thousand klines
export const footprintBars = (tf: Timeframe) => Math.max(12, Math.min(60, Math.floor(MAX_SUB / (TF_SECONDS[tf] / SUB[tf][1]))));

export { niceStep };
/** Row height that gives a typical bar about `rows` price rows. */
export function rowStep(bars: { h: number; l: number }[], rows = 12) {
  const r = bars.map((b) => b.h - b.l).filter((x) => x > 0).sort((a, b) => a - b); if (!r.length) return 0;
  return niceStep(r[Math.floor(r.length / 2)] / rows);
}

export type FootRow = [price: number, buy: number, sell: number];
export type FootBar = { t: number; o: number; h: number; l: number; c: number; v: number; buy: number; delta: number; poc: number; rows: FootRow[] };
/** Builds the footprint of each parent bar from finer bars. `rows` are sorted from the lowest price up; price is the row's lower edge. */
export function footprint(parents: FlowBar[], sub: FlowBar[], step: number): FootBar[] {
  if (!(step > 0)) return [];
  const maps = parents.map(() => new Map<number, [number, number]>()); let j = 0;
  for (const s of sub) {
    while (j + 1 < parents.length && parents[j + 1].t <= s.t) j++;
    if (parents[j].t > s.t || !(s.v > 0)) continue;
    const lo = Math.floor(s.l / step + 1e-9), hi = Math.max(lo, Math.floor(s.h / step + 1e-9)); const n = hi - lo + 1; const b = s.buy / n, a = (s.v - s.buy) / n;
    for (let k = lo; k <= hi; k++) { const cell = maps[j].get(k); if (cell) { cell[0] += b; cell[1] += a; } else maps[j].set(k, [b, a]); }
  }
  return parents.map((p, i) => {
    const rows: FootRow[] = [...maps[i].entries()].sort((x, y) => x[0] - y[0]).map(([k, [b, a]]) => [+(k * step).toPrecision(12), b, a]);
    let poc = p.c, best = -1; for (const [price, b, a] of rows) if (b + a > best) { best = b + a; poc = price; }
    return { t: p.t, o: p.o, h: p.h, l: p.l, c: p.c, v: p.v, buy: p.buy, delta: 2 * p.buy - p.v, poc, rows };
  });
}
/** Rows where one side outweighs the diagonally opposite side by `ratio` (buyers lifting the offer against sellers one row below). */
export function imbalances(rows: FootRow[], ratio = 3) {
  const out: { price: number; side: "buy" | "sell" }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const below = rows[i - 1], above = rows[i + 1];
    if (below && rows[i][1] > 0 && rows[i][1] >= ratio * below[2] && below[2] > 0) out.push({ price: rows[i][0], side: "buy" });
    if (above && rows[i][2] > 0 && rows[i][2] >= ratio * above[1] && above[1] > 0) out.push({ price: rows[i][0], side: "sell" });
  }
  return out;
}
export async function footprintOf(ticker: string, tf: Timeframe) {
  const n = footprintBars(tf); const parents = await flowOf(ticker, tf, n); if (!parents.length) return { step: 0, bars: [] as FootBar[], sub: SUB[tf][0] };
  const [iv, sec] = SUB[tf]; const from = parents[0].t; const end = Math.floor(Date.now() / 1000);
  // fixed thousand-bar chunks: all but the newest never change, so they are asked by end time and cached longer
  const len = 1000 * sec; const first = Math.floor(from / len), last = Math.floor(end / len); const jobs: Promise<FlowBar[]>[] = [flowBars(ticker, iv, 1000)];
  for (let k = Math.max(first, last - MAX_SUB / 1000); k < last; k++) jobs.push(flowBars(ticker, iv, 1000, (k + 1) * len * 1000 - 1));
  const sub = (await Promise.all(jobs.map((j) => j.catch(() => [] as FlowBar[])))).flat();
  const seen = new Set<number>(); const clean = sub.filter((s) => s.t >= from && !seen.has(s.t) && seen.add(s.t)).sort((a, b) => a.t - b.t);
  const have = clean[0]?.t ?? Infinity; const usable = parents.filter((p) => p.t >= have || p.t + TF_SECONDS[tf] > have);
  const step = rowStep(usable); return { step, bars: footprint(usable, clean, step), sub: iv };
}

// ---------- order book ----------
export type Book = { bids: [number, number][]; asks: [number, number][] };
export const parseBook = (j: { bids: [string, string][]; asks: [string, string][] }): Book => ({ bids: j.bids.map(([p, q]) => [+p, +q]), asks: j.asks.map(([p, q]) => [+p, +q]) });
export type DepthPoint = { p: number; q: number; cum: number };
/** Cumulative depth on each side within `pct` percent of the mid price, in `n` steps per side. Bids run from the mid down, asks from the mid up. */
export function depthCurve(book: Book, pct = 2, n = 60) {
  const bb = book.bids[0]?.[0], ba = book.asks[0]?.[0]; if (!bb || !ba) return null;
  const mid = (bb + ba) / 2;
  // the exchange serves a limited number of levels: never draw further than the book really reaches
  const lb = book.bids[book.bids.length - 1][0], la = book.asks[book.asks.length - 1][0]; const reach = (Math.min(mid - lb, la - mid) / mid) * 100;
  pct = Math.min(pct, reach); const w = (mid * pct) / 100 / n;
  const side = (rows: [number, number][], dir: 1 | -1) => {
    const q = new Array<number>(n).fill(0);
    for (const [p, x] of rows) { const k = Math.floor(((p - mid) * dir) / w); if (k >= 0 && k < n) q[k] += x; }
    let cum = 0; return q.map((x, k): DepthPoint => ({ p: mid + dir * (k + 1) * w, q: x, cum: (cum += x) }));
  };
  const bids = side(book.bids, -1), asks = side(book.asks, 1);
  const bq = bids[n - 1].cum, aq = asks[n - 1].cum;
  return { mid, pct, spreadPct: ((ba - bb) / mid) * 100, bids, asks, bidQty: bq, askQty: aq, imbalance: bq + aq ? (bq - aq) / (bq + aq) : 0 };
}
/** The largest resting orders (walls) on each side, as price levels grouped to `step`. */
export function walls(book: Book, step: number, top = 5) {
  const group = (rows: [number, number][]) => { const m = new Map<number, number>(); for (const [p, q] of rows) { const k = Math.floor(p / step + 1e-9) * step; m.set(k, (m.get(k) ?? 0) + q); } return [...m.entries()].map(([p, q]) => ({ p: +p.toPrecision(12), q })).sort((a, b) => b.q - a.q).slice(0, top); };
  return { bids: group(book.bids), asks: group(book.asks) };
}
/** One column of the heat map: resting quantity per price bin. Bin k covers [k*step, (k+1)*step). */
export function heatColumn(book: Book, step: number, mid: number, pct = 1.5) {
  const lo = Math.floor((mid * (1 - pct / 100)) / step), hi = Math.floor((mid * (1 + pct / 100)) / step); const q = new Array<number>(hi - lo + 1).fill(0);
  for (const rows of [book.bids, book.asks]) for (const [p, x] of rows) { const k = Math.floor(p / step + 1e-9) - lo; if (k >= 0 && k < q.length) q[k] += x; }
  return { k0: lo, q: q.map((x) => +x.toPrecision(4)) };
}
