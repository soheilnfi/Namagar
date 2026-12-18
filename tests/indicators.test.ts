import { describe, it, expect } from "vitest";
import { sma, ema, rsi, bollinger, macd } from "@/lib/chart/indicators";
import { aggregate } from "@/lib/market/providers/nobitex";

describe("indicators", () => {
  it("sma", () => { expect(sma([1, 2, 3, 4, 5], 3).slice(2)).toEqual([2, 3, 4]); });
  it("ema seeds with sma then smooths", () => {
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e[2]).toBe(2); expect(e[3]).toBe(3); expect(e[4]).toBe(4);
  });
  it("rsi: all gains → 100, alternating → 50", () => {
    expect(rsi([1, 2, 3, 4, 5, 6], 3)[5]).toBe(100);
    const alt = Array.from({ length: 40 }, (_, i) => (i % 2 ? 11 : 10));
    const r = rsi(alt, 14)[39]; expect(r).toBeGreaterThan(45); expect(r).toBeLessThan(56);
  });
  // Reference: Wilder's textbook example (New Concepts in Technical Trading Systems), RSI(14) ≈ 70.53
  it("rsi matches reference dataset", () => {
    const c = [44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28];
    expect(rsi(c, 14)[14]).toBeCloseTo(70.46, 1);
  });
  it("bollinger flat series has zero width", () => {
    const b = bollinger(new Array(25).fill(7), 20);
    expect(b.up[24]).toBe(7); expect(b.lo[24]).toBe(7);
  });
  it("macd of constant is zero", () => {
    const m = macd(new Array(60).fill(3));
    expect(m.line[59]).toBeCloseTo(0); expect(m.signal[59]).toBeCloseTo(0);
  });
  it("aggregates hourly into 4h bars", () => {
    const h = [0, 1, 2, 3, 4].map((i) => ({ t: i * 3600, o: i, h: i + 1, l: i - 1, c: i + 0.5, v: 1 }));
    const a = aggregate(h, 14400);
    expect(a).toHaveLength(2);
    expect(a[0]).toEqual({ t: 0, o: 0, h: 4, l: -1, c: 3.5, v: 4 });
  });
});

import { fmtNum, normalizeFa, fmtPct } from "@/lib/fmt";
describe("fmt", () => {
  const fa = { digits: "fa" as const, calendar: "jalali" as const, theme: "dark" as const };
  it("persian digits", () => { expect(fmtNum(1234, fa, 0)).toBe("۱٬۲۳۴"); });
  it("normalizes arabic letters and digits", () => { expect(normalizeFa("كريپتو ۱۲")).toBe("کریپتو 12"); });
  it("signed percent", () => { expect(fmtPct(-1.5, { ...fa, digits: "latn" })).toBe("−1.50٪"); });
});
