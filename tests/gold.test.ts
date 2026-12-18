import { describe, it, expect } from "vitest";
import { intrinsic, bubblePct, hiddenDollar, robustMedian, bubbleSeries, TROY_OZ_G } from "@/lib/market/gold";

describe("gold math", () => {
  it("intrinsic value of one ounce of pure gold = ounce × dollar", () => {
    expect(intrinsic(TROY_OZ_G, 2000, 100_000)).toBeCloseTo(200_000_000);
  });
  it("bubble and hidden dollar agree", () => {
    const v = intrinsic(7.3197, 3656.38, 290_920);
    expect(bubblePct(v * 1.05, v)).toBeCloseTo(5);
    expect(hiddenDollar(v, 7.3197, 3656.38)).toBeCloseTo(290_920);
  });
  it("robust median drops a manipulated source", () => {
    const r = robustMedian([290_000, 291_000, 292_000, 450_000]);
    expect(r.dropped).toBe(1); expect(r.value).toBe(291_000);
  });
  it("bubble series carries ounce over missing days", () => {
    const d = 86400;
    const s = bubbleSeries([{ t: 0, c: 110 }, { t: d, c: 120 }], [{ t: 0, c: TROY_OZ_G }], [{ t: 0, c: 1 }, { t: d, c: 1 }], 100);
    expect(s.map((x) => Math.round(x.bubble))).toEqual([10, 20]);
  });
});
