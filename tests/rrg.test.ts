import { describe, it, expect } from "vitest";
import { quadrantOf, rrg, rrgHave, rrgNeed, RRG_PRESETS, QUADRANT_FA } from "../lib/market/rrg";
import { byDay, corrMatrix, indexed, inToman, pairCorrelation, sharedDays, valueAt } from "../lib/market/intermarket";

const P = { fast: 3, slow: 6, mom: 2 };
const grow = (n: number, r: number, from = 100) => Array.from({ length: n }, (_, i) => from * (1 + r) ** i);
describe("relative rotation", () => {
  it("needs slow + mom shared days for a first reading", () => {
    expect(rrgNeed(P)).toBe(8); expect(rrgNeed(RRG_PRESETS.mid)).toBe(40);
    expect(rrg(grow(7, 0.01), grow(7, 0), P)).toEqual([]);
    expect(rrg(grow(8, 0.01), grow(8, 0), P)).toHaveLength(1);
    expect(rrg(grow(30, 0.01), grow(30, 0), P, 5)).toHaveLength(5);
  });
  it("a member that moves exactly with the benchmark sits at 100 / 100", () => {
    const b = grow(20, 0.02); const t = rrg(b.map((x) => x * 3), b, P);
    for (const p of t) { expect(p.ratio).toBeCloseTo(100, 9); expect(p.momentum).toBeCloseTo(100, 9); }
  });
  it("steady outperformance: strength above 100, momentum flat at 100", () => {
    const t = rrg(grow(30, 0.02), grow(30, 0.005), P); const last = t[t.length - 1];
    expect(last.ratio).toBeGreaterThan(100); expect(last.momentum).toBeCloseTo(100, 6);
    expect(quadrantOf({ ratio: 100, momentum: 100 })).toBe("leading"); // on the line counts as the upper side
  });
  it("quadrants turn as relative strength turns", () => {
    const b = grow(40, 0);
    // falls against the benchmark for 25 days, then recovers: still below its longer average, but closing the gap
    const m = [...grow(25, -0.02), ...grow(15, 0.03, 100 * 0.98 ** 24)].slice(0, 26);
    const up = rrg(m, b.slice(0, 26), P); expect(quadrantOf(up[up.length - 1])).toBe("improving");
    const down = rrg(grow(30, -0.02), grow(30, 0), P); expect(down[down.length - 1].ratio).toBeLessThan(100);
    // rises, then stalls: above its longer average, advantage shrinking
    const w = rrg([...grow(20, 0.03), ...grow(2, -0.005, 100 * 1.03 ** 19)], grow(22, 0), P); expect(quadrantOf(w[w.length - 1])).toBe("weakening");
    expect(quadrantOf({ ratio: 99, momentum: 99 })).toBe("lagging"); expect(QUADRANT_FA.lagging).toBe("عقب‌مانده");
  });
  it("positions without a price on either side are skipped", () => {
    const m: (number | null)[] = grow(12, 0.01); m[3] = null; const b: (number | null)[] = grow(12, 0); b[7] = null; b[8] = 0;
    expect(rrgHave(m, b)).toBe(9); expect(rrg(m, b, P)).toHaveLength(2);
  });
});

const D = 86400; const pts = (start: number, cs: (number | null)[]) => cs.flatMap((c, i) => (c == null ? [] : [{ t: (start + i) * D + 3600, c }]));
describe("intermarket", () => {
  it("keeps one close per day and finds the last close before a holiday", () => {
    const s = byDay(pts(100, [10, 11, null, null, 12, 0])); expect(s.size).toBe(3);
    expect(valueAt(s, 103)).toBe(11); expect(valueAt(s, 104)).toBe(12); expect(valueAt(s, 99)).toBeNull(); expect(valueAt(s, 120)).toBeNull();
  });
  it("turns a dollar price into toman with the dollar of the same day, or the last one quoted", () => {
    const btc = byDay(pts(100, [50, 60, 70])), usd = byDay(pts(98, [1000, null, 1100, null, 1200]));
    expect([...inToman(btc, usd)]).toEqual([[100, 55000], [101, 66000], [102, 84000]]);
    expect(inToman(btc, new Map()).size).toBe(0);
  });
  it("correlates returns between days both markets traded", () => {
    // b trades every day, a skips two of them: returns run between the shared days of both
    const a = byDay(pts(0, [100, 110, null, null, 99, 108.9, 103.455, 113.8])), b = byDay(pts(0, [10, 11, 5, 99, 9.9, 10.89, 10.3455, 11.38]));
    expect(sharedDays([a, b])).toEqual([0, 1, 4, 5, 6, 7]); expect(sharedDays([a, b], 4)).toEqual([4, 5, 6, 7]);
    const same = pairCorrelation(a, b, 0, 3); expect(same.n).toBe(5); expect(same.r).toBeCloseTo(1, 6); // b's wild days in between are never seen
    const x = byDay(pts(0, [100, 104, 101, 107, 103, 110, 108])), y = byDay(pts(0, [50, 52, 50.5, 53.5, 51.5, 55, 54])), z = byDay(pts(0, [50, 48, 49.5, 46.5, 48.5, 45, 46]));
    expect(pairCorrelation(x, y, 0, 3).r).toBeGreaterThan(0.99); expect(pairCorrelation(x, z, 0, 3).r).toBeLessThan(-0.95);
    expect(pairCorrelation(x, y, 0, 20)).toEqual({ r: null, n: 6 }); // too few shared days: no number rather than a shaky one
    const m = corrMatrix([x, y, z], 0, 3); expect(m[0][0]).toBe(1); expect(m[0][1]).toBe(m[1][0]); expect(m[1][2]).toBeLessThan(0);
  });
  it("indexes performance to 100 at the start of the window", () => {
    const s = byDay(pts(100, [200, 210, null, 220, 250]));
    expect(indexed(s, 101)).toEqual([{ t: 101 * D, v: 100 }, { t: 103 * D, v: (220 / 210) * 100 }, { t: 104 * D, v: (250 / 210) * 100 }]);
    expect(indexed(s, 102)[0]).toEqual({ t: 103 * D, v: (220 / 210) * 100 }); // closed on the first day: measured from the last close before it
    expect(indexed(s, 50)).toEqual([]);
  });
});
