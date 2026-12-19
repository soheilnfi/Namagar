import { describe, it, expect } from "vitest";
import { positions, heldAt, twrCurve, xirr, maxDrawdown, var95, beta, correlation, concentration, rebalance, whatIf, roundTrips, behaviour, monthly, manualPrice, type Tx } from "../lib/portfolio/calc";
import { parseCsv, importCsv, parseDate, parseSide, num } from "../lib/portfolio/importer";

const D = 86400; let n = 0;
const tx = (side: Tx["side"], qty: number, price: number, day: number, extra: Partial<Tx> = {}): Tx => ({ id: String(++n), symbol: "A", side, qty, price, fee: 0, at: 1_700_000_000 + day * D, ...extra });
describe("positions", () => {
  it("FIFO and average differ on realized profit", () => {
    const t = [tx("buy", 10, 100, 0), tx("buy", 10, 200, 1), tx("sell", 10, 300, 2)];
    expect(positions(t, "avg").get("A")!.realized).toBe(1500);
    expect(positions(t, "fifo").get("A")!.realized).toBe(2000);
    expect(positions(t, "fifo").get("A")!.avgCost).toBe(200);
  });
  it("bonus shares lower the average cost, dividends are income", () => {
    const t = [tx("buy", 100, 1000, 0), tx("bonus", 100, 0, 1), tx("dividend", 200, 50, 2), tx("dividend", 200, 70, 3, { paid: false })];
    const p = positions(t).get("A")!; expect(p.qty).toBe(200); expect(p.avgCost).toBe(500); expect(p.income).toBe(10000);
    expect(heldAt(t, "A", t[1].at)).toBe(200);
  });
  it("tax counts as a cost", () => { expect(positions([tx("buy", 1, 100, 0, { tax: 5, fee: 1 })]).get("A")!.cost).toBe(106); });
  it("manual price uses the latest mark", () => { const t = [tx("buy", 1, 100, 0, { symbol: "M:Home" }), tx("mark", 1, 150, 5, { symbol: "M:Home" })]; expect(manualPrice(t, "M:Home")).toBe(150); expect(positions(t).get("M:Home")!.qty).toBe(1); });
});
describe("returns", () => {
  it("TWR ignores deposits", () => {
    // day0: put 100; day1: +10% → 110; day2: deposit 110 → 220, flat; day3: +10% → 242
    const c = twrCurve([{ t: 0, value: 100, flow: 100 }, { t: 1, value: 110, flow: 0 }, { t: 2, value: 220, flow: 110 }, { t: 3, value: 242, flow: 0 }]);
    expect(c[3].r).toBeCloseTo(21, 6);
  });
  it("XIRR of doubling in one year is 100%", () => { expect(xirr([{ t: 0, amount: -100 }, { t: 365.25 * D, amount: 200 }])!).toBeCloseTo(100, 3); expect(xirr([{ t: 0, amount: 100 }])).toBeNull(); });
  it("monthly returns chain to the total", () => {
    const pts = [0, 10, 21].map((r, i) => ({ t: Date.UTC(2026, i, 15) / 1000, r }));
    const m = monthly(pts); expect(m.length).toBe(3); expect(m[1].pct).toBeCloseTo(10, 6); expect(m[2].pct).toBeCloseTo(10, 6);
  });
});
describe("risk and planning", () => {
  it("drawdown, VaR, beta, correlation, concentration", () => {
    expect(maxDrawdown([1, 1.2, 0.9, 1.3])).toBeCloseTo(-25, 6);
    const r = Array.from({ length: 100 }, (_, i) => (i % 10 === 0 ? -0.05 : 0.01)); expect(var95(r)).toBeCloseTo(5, 6);
    const m = Array.from({ length: 50 }, (_, i) => Math.sin(i) / 100); expect(beta(m.map((x) => 2 * x), m)!).toBeCloseTo(2, 6); expect(correlation(m, m.map((x) => -x))!).toBeCloseTo(-1, 6);
    expect(concentration([50, 50]).hhi).toBe(5000);
  });
  it("rebalance and what-if", () => {
    const t = rebalance([{ symbol: "A", value: 80, price: 10 }, { symbol: "B", value: 20, price: 5 }], { A: 50, B: 50 });
    expect(t.find((x) => x.symbol === "A")!.amount).toBe(-30); expect(t.find((x) => x.symbol === "B")!.qty).toBe(6);
    expect(whatIf([{ symbol: "A", value: 50 }, { symbol: "B", value: 50 }], "A", 100)[0]).toEqual({ symbol: "A", value: 150, pct: 75 });
  });
});
describe("behaviour", () => {
  it("round trips and stats", () => {
    const t = [tx("buy", 10, 100, 0, { strategy: "شکست" }), tx("sell", 10, 120, 3), tx("buy", 10, 100, 5, { strategy: "اصلاح" }), tx("sell", 10, 90, 40)];
    const trips = roundTrips(t); expect(trips.length).toBe(2); expect(trips[0].pnl).toBe(200); expect(trips[1].days).toBe(35);
    const b = behaviour(trips); expect(b.winRate).toBe(50); expect(b.byStrategy.length).toBe(2); expect(b.profitFactor).toBe(2);
  });
});
describe("importer", () => {
  it("csv with quotes and delimiters", () => { expect(parseCsv('a;b\n"x;y";2\n')).toEqual([["a", "b"], ["x;y", "2"]]); expect(parseCsv("﻿a,b\r\n1,2")).toEqual([["a", "b"], ["1", "2"]]); });
  it("dates, sides, numbers", () => {
    expect(new Date(parseDate("1403/01/01")! * 1000).toISOString().slice(0, 10)).toBe("2024-03-20");
    expect(new Date(parseDate("۱۴۰۳/۰۱/۰۱ 09:30")! * 1000).toISOString()).toBe("2024-03-20T06:00:00.000Z");
    expect(parseSide("خرید")).toBe("buy"); expect(parseSide("SELL")).toBe("sell"); expect(parseSide("?")).toBeNull();
    expect(num("۱٬۲۳۴٫۵")).toBe(1234.5); expect(num("(12)")).toBe(-12);
  });
  it("maps a broker file, flags bad rows, converts rial pairs, no formula evaluation", () => {
    const text = "تاریخ,نماد,نوع معامله,تعداد,قیمت,کارمزد\n1403/05/01,فولاد,خرید,100,\"5,000\",10\n1403/05/02,ناشناس,خرید,1,1,0\n1403/05/03,BTCRLS,فروش,1,=1+1,0\n1403/05/04,BTCRLS,خرید,0.5,40000000000,0";
    const r = importCsv(text, (s) => (s === "فولاد" ? { symbol: "FOOLAD", factor: 1 } : /RLS$/.test(s) ? { symbol: "BTCIRT", factor: 0.1 } : null));
    expect(r.error).toBeUndefined();
    expect(r.rows[0].tx).toMatchObject({ symbol: "FOOLAD", side: "buy", qty: 100, price: 5000, fee: 10 });
    expect(r.rows[1].error).toBe("نماد ناشناخته"); expect(r.rows[2].error).toBe("تعداد یا قیمت نامعتبر");
    expect(r.rows[3].tx!.price).toBe(4_000_000_000);
  });
  it("reports missing columns", () => { expect(importCsv("a,b\n1,2", () => null).error).toMatch(/ستون/); });
});
