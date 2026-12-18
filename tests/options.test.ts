import { describe, it, expect } from "vitest";
import { bs, impliedVol, analyze, payoffAt, probProfit, coveredCall, type Leg } from "@/lib/options/bs";
import { parseOptionName } from "@/lib/tse/parse";
import { jalaliToGregorian } from "@/lib/tse/jalali";

describe("black-scholes (Hull 15.6)", () => {
  const p = { S: 42, K: 40, T: 0.5, r: 0.1, sigma: 0.2 };
  it("prices", () => {
    expect(bs({ ...p, kind: "call" }).price).toBeCloseTo(4.76, 2);
    expect(bs({ ...p, kind: "put" }).price).toBeCloseTo(0.81, 2);
  });
  it("greeks", () => {
    const c = bs({ ...p, kind: "call" });
    expect(c.delta).toBeCloseTo(0.7791, 3);
    expect(bs({ ...p, kind: "put" }).delta).toBeCloseTo(0.7791 - 1, 3);
    expect(c.gamma).toBeCloseTo(0.0500, 3);
  });
  it("put-call parity", () => {
    const c = bs({ ...p, kind: "call" }).price, q = bs({ ...p, kind: "put" }).price;
    expect(c - q).toBeCloseTo(p.S - p.K * Math.exp(-p.r * p.T), 6);
  });
  it("implied vol recovers sigma", () => { expect(impliedVol(4.759, { ...p, kind: "call" })!).toBeCloseTo(0.2, 3); });
  it("implied vol rejects impossible prices", () => { expect(impliedVol(1, { ...p, kind: "call" })).toBeNull(); });
});
describe("strategies", () => {
  const bullCall: Leg[] = [{ type: "call", side: 1, qty: 1, strike: 100, premium: 5 }, { type: "call", side: -1, qty: 1, strike: 110, premium: 2 }];
  it("bull call spread: bounded, breakeven at 103", () => {
    const a = analyze(bullCall, 105);
    expect(a.maxProfit).toBeCloseTo(7); expect(a.maxLoss).toBeCloseTo(-3); expect(a.breakevens[0]).toBeCloseTo(103, 0);
  });
  it("naked call: unlimited loss", () => { expect(analyze([{ type: "call", side: -1, qty: 1, strike: 100, premium: 5 }], 100).maxLoss).toBe(-Infinity); });
  it("covered call payoff", () => { expect(payoffAt([{ type: "stock", side: 1, qty: 1, strike: 0, premium: 100 }, { type: "call", side: -1, qty: 1, strike: 110, premium: 4 }], 130)).toBe(14); });
  it("probability of profit is a probability", () => { const pp = probProfit(bullCall, 105, 0.25, 0.25, 0.4); expect(pp).toBeGreaterThan(0); expect(pp).toBeLessThan(1); });
  it("covered call return", () => { expect(coveredCall(100, 110, 4, 30).ifCalledReturn).toBeCloseTo(((110 - 96) / 96) * 100); });
});
describe("tse helpers", () => {
  it("parses option names in three date formats", () => {
    expect(parseOptionName("اختيارخ وبملت-1100-1405/11/21")).toEqual({ underlying: "وبملت", strike: 110, expiry: { y: 1405, m: 11, d: 21 } });
    expect(parseOptionName("اختيارخ فزر-350000-14051223")!.expiry).toEqual({ y: 1405, m: 12, d: 23 });
    expect(parseOptionName("اختيارخ دارونو-68000-05/11/14")!.expiry).toEqual({ y: 1405, m: 11, d: 14 });
  });
  it("jalali to gregorian", () => {
    expect(jalaliToGregorian(1405, 1, 1).toISOString().slice(0, 10)).toBe("2026-03-21");
    expect(jalaliToGregorian(1405, 9, 28).toISOString().slice(0, 10)).toBe("2026-12-19");
  });
});
describe("covered call", () => {
  it("static vs if-called, simple annualized", () => {
    const c = coveredCall(100, 110, 4, 73);
    expect(c.staticReturn).toBeCloseTo((4 / 96) * 100); expect(c.ifCalledReturn).toBeCloseTo((14 / 96) * 100);
    expect(c.annualized).toBeCloseTo(c.staticReturn * 5);
    expect(coveredCall(100, 90, 15, 30).staticReturn).toBeCloseTo((5 / 85) * 100); // ITM: called at 90
  });
});
