import { describe, it, expect } from "vitest";
import { breakevenWinRate, positionSize } from "../lib/risk/position";
import { alignment, mtfRow } from "../lib/symbols/mtf";
import type { Candle } from "../lib/market/types";

describe("position size", () => {
  it("fits the chosen loss between entry and stop", () => {
    const r = positionSize({ balance: 10_000, riskPct: 1, entry: 100, stop: 95, target: 115 }); if ("error" in r) throw new Error(r.error);
    expect(r.side).toBe("long"); expect(r.riskAmount).toBe(100); expect(r.qty).toBe(20); expect(r.value).toBe(2000); expect(r.loss).toBe(100); expect(r.rr).toBe(3); expect(r.profit).toBe(300); expect(r.stopPct).toBe(-5); expect(r.capped).toBe(false);
  });
  it("fees make each unit cost more and move the break-even", () => {
    const r = positionSize({ balance: 10_000, riskPct: 1, entry: 100, stop: 95, feeInPct: 1, feeOutPct: 1 }); if ("error" in r) throw new Error(r.error);
    expect(r.perUnit).toBeCloseTo(5 + 1 + 0.95, 10); expect(r.qty).toBeCloseTo(100 / 6.95, 10); expect(r.breakeven).toBeCloseTo(101 / 0.99, 10); expect(r.profit).toBeNull();
  });
  it("a short has its stop above the entry", () => {
    const r = positionSize({ balance: 1000, riskPct: 2, entry: 50, stop: 52, target: 44, leverage: 5 }); if ("error" in r) throw new Error(r.error);
    expect(r.side).toBe("short"); expect(r.qty).toBe(10); expect(r.rr).toBe(3); expect(r.margin).toBe(100);
  });
  it("is capped by what the balance can carry, and rounds down to the lot", () => {
    const r = positionSize({ balance: 1000, riskPct: 5, entry: 100, stop: 99.5, lot: 1 }); if ("error" in r) throw new Error(r.error);
    expect(r.capped).toBe(true); expect(r.qty).toBe(10); expect(r.loss).toBe(5); expect(r.lossPct).toBe(0.5);
    expect(positionSize({ balance: 100, riskPct: 1, entry: 100, stop: 90, lot: 1 })).toEqual({ error: expect.any(String) });
    expect(positionSize({ balance: 100, riskPct: 1, entry: 100, stop: 100 })).toEqual({ error: expect.any(String) });
  });
  it("win rate needed at a reward-to-risk", () => { expect(breakevenWinRate(3)).toBe(25); expect(breakevenWinRate(1)).toBe(50); });
});
describe("multi-timeframe row", () => {
  const rising: Candle[] = Array.from({ length: 260 }, (_, i) => ({ t: i * 3600, o: 100 + i, h: 101.5 + i, l: 99.5 + i, c: 101 + i, v: 10 }));
  it("needs enough bars, and reads a steady rise as bullish above both averages", () => {
    expect(mtfRow("1h", rising.slice(0, 10))).toBeNull();
    const r = mtfRow("1h", rising)!; expect(r.trend).toBe(2); expect(r.ma).toBe(1); expect(r.score).toBeGreaterThan(0.5); expect(r.rsi).toBeGreaterThan(70); expect(r.changePct).toBeGreaterThan(0);
  });
  it("alignment counts the sides", () => {
    const rows = [0.6, 0.3, -0.4, 0].map((score, i) => ({ ...mtfRow("1h", rising)!, tf: String(i), score }));
    const a = alignment(rows)!; expect([a.up, a.down, a.flat]).toEqual([2, 1, 1]); expect(a.agree).toBe(0.5); expect(a.score).toBeCloseTo(0.125, 10); expect(alignment([])).toBeNull();
  });
});
