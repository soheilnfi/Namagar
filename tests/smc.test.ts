import { describe, it, expect } from "vitest";
import { fairValueGaps, marketStructure, orderBlocks, structure, sweeps, swings } from "../lib/chart/smc";
import type { Candle } from "../lib/market/types";

/** Candles from closes: each opens at the previous close, with a small wick on both sides. */
const from = (closes: number[], wick = 0.2): Candle[] => closes.map((c, i) => { const o = i ? closes[i - 1] : c; return { t: i * 60, o, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, c, v: 1 }; });
describe("market structure", () => {
  // up to a high at index 4, down to a low at 8, up through the high, then down through the higher low
  const closes = [10, 11, 12, 13, 14, 13, 12, 11, 10.5, 11, 12, 13, 14.5, 15.5, 16, 15, 14, 13, 12, 11, 10, 9, 8];
  const c = from(closes);
  it("finds confirmed swing highs and lows", () => {
    const s = swings(c, 2); expect(s.filter((x) => x.high).map((x) => x.i)).toEqual([4, 14]); expect(s.filter((x) => !x.high).map((x) => x.i)).toEqual([8]);
  });
  it("the first break with no prior direction is a BOS, a break against it a CHoCH", () => {
    const b = structure(c, swings(c, 2), 2);
    expect(b[0]).toMatchObject({ i: 12, from: 4, up: true, choch: false }); // close 14.5 above the swing high 14.2
    expect(b[1]).toMatchObject({ from: 8, up: false, choch: true }); expect(c[b[1].i].c).toBeLessThan(10.3);
  });
  it("order block is the last down candle before the breaking move", () => {
    const b = structure(c, swings(c, 2), 2); const ob = orderBlocks(c, b);
    expect(ob[0]).toMatchObject({ i: 8, bull: true, top: c[8].h, bottom: c[8].l }); // candle 8 closed down just before the rally
    expect(ob[0].touched).not.toBeNull(); expect(ob[0].broken).not.toBeNull(); // the later sell-off came back and closed through it
  });
  it("fair value gap: first and third candle do not overlap; filled when price trades through it", () => {
    const g: Candle[] = [{ t: 0, o: 10, h: 10.5, l: 9.8, c: 10.4, v: 1 }, { t: 1, o: 10.4, h: 12.6, l: 10.3, c: 12.5, v: 1 }, { t: 2, o: 12.5, h: 13, l: 11.5, c: 12.9, v: 1 }, { t: 3, o: 12.9, h: 13, l: 11, c: 11.2, v: 1 }, { t: 4, o: 11.2, h: 11.3, l: 10.4, c: 10.6, v: 1 }];
    const f = fairValueGaps(g, 0); expect(f[0]).toMatchObject({ i: 1, bull: true, bottom: 10.5, top: 11.5, touched: 3, broken: 4 });
    expect(fairValueGaps(g, 5)).toEqual([]); // too small against the average range
  });
  it("a sweep trades beyond a swing and closes back inside", () => {
    const s: Candle[] = [...from([10, 11, 12, 11, 10, 10.5, 11]), { t: 420, o: 11, h: 12.6, l: 10.9, c: 11.4, v: 1 }, ...from([11.4, 11]).map((x, i) => ({ ...x, t: 480 + i * 60 }))];
    const r = sweeps(s, swings(s, 2), 2); expect(r).toEqual([{ i: 7, from: 2, p: 12.2, high: true }]);
    expect(marketStructure(s, 2).sweeps.length).toBe(1);
  });
});
