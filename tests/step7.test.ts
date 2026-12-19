import { describe, it, expect } from "vitest";
import { splitSymbol } from "@/lib/symbols/split";
import { oscillators, movingAverages, summarize, labelOf, perf, seasonals, keyStats } from "@/lib/symbols/analysis";
import { dmBody, strangerCap, pair } from "@/lib/social/dm";
import type { Candle } from "@/lib/market/types";

const day = 86400;
const series = (n: number, f: (i: number) => number): Candle[] => Array.from({ length: n }, (_, i) => { const c = f(i); return { t: Date.UTC(2023, 0, 1) / 1000 + i * day, o: c * 0.995, h: c * 1.01, l: c * 0.99, c, v: 1000 + i }; });

describe("symbol icons", () => {
  it("splits base and quote", () => {
    expect(splitSymbol("BTCUSDT")).toEqual(["BTC", "USDT"]); expect(splitSymbol("USDIRT")).toEqual(["USD", "IRT"]);
    expect(splitSymbol("XAUUSD")).toEqual(["XAU", "USD"]); expect(splitSymbol("SEKKEH")).toEqual(["SEKKEH", null]); expect(splitSymbol("TSE_123456")).toEqual(["TSE_123456", null]);
  });
});
describe("symbol analysis", () => {
  it("a steady uptrend reads bullish on moving averages", () => {
    const c = series(300, (i) => 100 + i); const m = summarize(movingAverages(c));
    expect(m.buy).toBe(12); expect(m.label).toBe("صعودی قوی");
    expect(oscillators(c).length).toBe(8);
  });
  it("labels by score", () => { expect(labelOf(0)).toBe("خنثی"); expect(labelOf(-0.3)).toBe("نزولی"); expect(labelOf(0.8)).toBe("صعودی قوی"); });
  it("performance over days", () => { const c = series(40, (i) => 100 + i); expect(perf(c, 7)).toBeCloseTo(((139 - 132) / 132) * 100, 6); expect(perf(c, 400)).toBeNull(); });
  it("seasonals average months across years and skip the partial first month", () => {
    const s = seasonals(series(800, (i) => 100 * Math.pow(1.001, i)));
    expect(s.years.length).toBe(3); expect(s.years[s.years.length - 1].months[0]).toBeNull();
    expect(s.avg[5].avg).toBeGreaterThan(0); expect(s.avg[5].up).toBe(100);
  });
  it("key stats 52-week range", () => { const k = keyStats(series(400, (i) => 100 + i)); expect(k.high52).toBeCloseTo(499 * 1.01, 6); expect(k.low52).toBeGreaterThan(100); });
});
describe("direct messages", () => {
  it("refuses outside links, phone numbers and empty text", () => {
    expect(dmBody("سلام").ok).toBe(true); expect(dmBody("ببین https://evil.example.com").ok).toBe(false);
    expect(dmBody("زنگ بزن 09121234567").ok).toBe(false); expect(dmBody("   ").ok).toBe(false);
    expect(dmBody("کدال https://codal.ir/x").ok).toBe(true);
  });
  it("new accounts get fewer stranger threads; pairs are ordered", () => { expect(strangerCap(5, 2)).toBe(2); expect(strangerCap(5, 30)).toBe(5); expect(pair(9, 3)).toEqual([3, 9]); });
});
