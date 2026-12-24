import { describe, it, expect } from "vitest";
import { depthCurve, footprint, footprintBars, heatColumn, imbalances, niceStep, rowStep, walls, type FootRow } from "../lib/market/orderflow";
import type { FlowBar } from "../lib/market/derivatives";

const bar = (t: number, l: number, h: number, v: number, buy: number): FlowBar => ({ t, o: l, h, l, c: h, v, buy });
describe("order flow", () => {
  it("row steps are 1, 2 or 5 times a power of ten", () => {
    expect(niceStep(0.03)).toBe(0.05); expect(niceStep(7)).toBe(10); expect(niceStep(1)).toBe(1); expect(niceStep(120)).toBe(200);
    expect(rowStep([{ h: 110, l: 100 }, { h: 124, l: 100 }, { h: 103, l: 100 }], 10)).toBe(1); // median range 10 over ten rows
  });
  it("never asks for more than six thousand sub-bars", () => { expect(footprintBars("1m")).toBe(60); expect(footprintBars("5m")).toBe(20); expect(footprintBars("15m")).toBe(60); expect(footprintBars("1W")).toBe(35); });
  it("spreads each sub-bar over the rows it traded through and keeps the totals", () => {
    const parents = [bar(0, 100, 104, 30, 18), bar(60, 102, 103, 10, 2)];
    const sub = [bar(0, 100, 101.9, 20, 12), bar(30, 103, 103.5, 10, 6), bar(60, 102, 102.5, 10, 2), bar(-5, 1, 2, 99, 99)];
    const f = footprint(parents, sub, 1);
    expect(f[0].rows).toEqual([[100, 6, 4], [101, 6, 4], [103, 6, 4]]);
    expect(f[0].rows.reduce((a, r) => a + r[1] + r[2], 0)).toBeCloseTo(30, 10); expect(f[0].delta).toBe(6); expect(f[0].poc).toBe(100);
    expect(f[1].rows).toEqual([[102, 2, 8]]); expect(f[1].delta).toBe(-6);
  });
  it("marks a side that outweighs the diagonal opposite three to one", () => {
    const rows: FootRow[] = [[100, 1, 2], [101, 9, 1], [102, 2, 5]];
    expect(imbalances(rows)).toEqual([{ price: 101, side: "buy" }]); // 9 bought at 101 against 2 sold at 100
    expect(imbalances([[100, 5, 9], [101, 1, 1]])).toEqual([{ price: 100, side: "sell" }]); // 9 sold at 100 against 1 bought at 101
  });
  const book = { bids: [[99.9, 1], [99.5, 2], [98, 4]] as [number, number][], asks: [[100.1, 3], [100.6, 1], [103, 9]] as [number, number][] };
  it("depth: cumulative from the mid outwards, clamped to how far the book reaches", () => {
    const d = depthCurve(book, 1, 10)!; expect(d.mid).toBe(100); expect(d.pct).toBe(1);
    expect(d.bidQty).toBe(3); expect(d.askQty).toBe(4); expect(d.imbalance).toBeCloseTo(-1 / 7, 10); expect(d.bids[0].cum).toBe(1); expect(d.bids[9].p).toBeCloseTo(99, 10);
    expect(depthCurve(book, 5, 10)!.pct).toBeCloseTo(2, 10); // the last bid is two percent away
    expect(depthCurve({ bids: [], asks: [] })).toBeNull();
  });
  it("walls and heat columns group resting orders by price step", () => {
    expect(walls(book, 1, 1)).toEqual({ bids: [{ p: 98, q: 4 }], asks: [{ p: 103, q: 9 }] });
    const h = heatColumn(book, 0.5, 100, 1); expect(h.k0).toBe(198); expect(h.q.length).toBe(5); expect(h.q[1]).toBe(3); expect(h.q[2]).toBe(3); expect(h.q[3]).toBe(1);
  });
});
