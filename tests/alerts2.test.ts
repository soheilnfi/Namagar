import { describe, it, expect } from "vitest";
import { conditionMet } from "../lib/alerts/eval";
import { indicatorCheck, lineAt, lineCross, patternCheck, volumeSpike, portfolioMetrics, render, inQuiet } from "../lib/alerts/advanced";
import { parseFormula, evalNode } from "../lib/chart/formula";
import type { Candle } from "../lib/market/types";

const bars = (closes: number[], v = 100): Candle[] => closes.map((c, i) => ({ t: 1_700_000_000 + i * 86400, o: c, h: c + 1, l: c - 1, c, v }));
const base = { value: 0, repeat: false, cooldownSec: 0, expiresAt: null, lastFiredAt: null, lastPrice: null };
describe("new snapshot kinds", () => {
  it("in_range fires on entering the band only", () => {
    const a = { ...base, kind: "in_range" as const, value: 100, params: { hi: 110 } };
    expect(conditionMet({ ...a, lastPrice: 95 }, { price: 105, changePct: 0 })).toBe(true);
    expect(conditionMet({ ...a, lastPrice: 104 }, { price: 105, changePct: 0 })).toBe(false);
    expect(conditionMet({ ...a, lastPrice: null }, { price: 105, changePct: 0 })).toBe(false);
  });
  it("limit up / down use the allowed range", () => {
    expect(conditionMet({ ...base, kind: "limit_up" }, { price: 1050, changePct: 5, maxAllowed: 1050, minAllowed: 950 })).toBe(true);
    expect(conditionMet({ ...base, kind: "limit_down" }, { price: 1000, changePct: 0, maxAllowed: 1050, minAllowed: 950 })).toBe(false);
    expect(conditionMet({ ...base, kind: "limit_up" }, { price: 1050, changePct: 5 })).toBe(false);
  });
  it("spread and funding compare absolute values", () => {
    expect(conditionMet({ ...base, kind: "spread", value: 1 }, { price: 1, changePct: 0, spreadPct: -1.5 })).toBe(true);
    expect(conditionMet({ ...base, kind: "funding", value: 0.1 }, { price: 1, changePct: 0, fundingPct: 0.01 })).toBe(false);
  });
  it("candle kinds never fire from the snapshot", () => { expect(conditionMet({ ...base, kind: "indicator" }, { price: 1, changePct: 0 })).toBe(false); });
});
describe("advanced evaluators", () => {
  it("indicator crossing a value fires on the crossing bar only", () => {
    const up = bars([...Array(30).fill(100).map((x, i) => x - i), ...Array(10).fill(0).map((_, i) => 71 + i * 4)]);
    let fired = 0; for (let n = 20; n <= up.length; n++) if (indicatorCheck(up.slice(0, n), { ind: "rsi", op: "cross_above", p: { len: 14 } }, 50).fire) fired++;
    expect(fired).toBe(1);
  });
  it("price crossing a moving average", () => {
    const c = bars([...Array(30).fill(100), 120]);
    expect(indicatorCheck(c, { ind: "sma", op: "cross_above", target: "price", p: { len: 10 } }, 0).fire).toBe(true);
  });
  it("line touch", () => {
    expect(lineAt({ t: 0, p: 100 }, { t: 10, p: 200 }, 20)).toBe(300);
    expect(lineCross({ t: 0, p: 100 }, { t: 10, p: 100 }, 99, 101, 5).fire).toBe(true);
    expect(lineCross({ t: 0, p: 100 }, { t: 10, p: 100 }, 98, 99, 5).fire).toBe(false);
    expect(lineCross({ t: 0, p: 100 }, { t: 10, p: 100 }, null, 101, 5).fire).toBe(false);
  });
  it("volume spike", () => {
    const c = bars(Array(25).fill(100)); c[24].v = 400;
    expect(volumeSpike(c, 3).fire).toBe(true); expect(volumeSpike(c, 5).fire).toBe(false);
  });
  it("pattern filter", () => { const c = bars(Array(10).fill(100)); expect(patternCheck(c, ["hammer"]).fire).toBe(false); });
  it("portfolio metrics", () => {
    const m = portfolioMetrics([{ symbol: "A", qty: 10, cost: 1000 }, { symbol: "B", qty: 1, cost: 1000 }], (s) => (s === "A" ? 150 : 500));
    expect(m.pnlPct).toBe(0); expect(m.rows.find((r) => r.symbol === "B")!.lossPct).toBe(50); expect(Math.round(m.rows.find((r) => r.symbol === "A")!.weightPct)).toBe(75);
  });
  it("message template", () => { expect(render("{name} به {price} رسید {x}", { name: "فولاد", price: "۵۰۰" })).toBe("فولاد به ۵۰۰ رسید {x}"); });
  it("quiet hours wrap past midnight (Tehran time)", () => {
    const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h, 0) - 3.5 * 3600e3); // h o'clock in Tehran
    const q = { quietFrom: "23:00", quietTo: "07:00" };
    expect(inQuiet(q, at(23))).toBe(true); expect(inQuiet(q, at(3))).toBe(true); expect(inQuiet(q, at(12))).toBe(false);
    expect(inQuiet({}, at(3))).toBe(false);
  });
  it("formula on single values", () => { expect(evalNode(parseFormula("A_X/B_Y*2"), { A_X: 10, B_Y: 4 })).toBe(5); });
});
