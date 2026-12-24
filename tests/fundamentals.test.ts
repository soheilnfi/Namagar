import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fsLines, fsRatios, keyFigures, sheetGrid, type Datasource, type Statements } from "../lib/tse/fundamental";
import { jalaliDay, storable } from "../lib/tse/fundStore";
import { fundMetrics, matches, METRICS } from "../lib/screener/eval";
import { compileFilter, passes } from "../lib/screener/code";

const J = (f: string) => JSON.parse(readFileSync(`data/tse-sample/${f}`, "utf8")) as Datasource;
const st: Statements = { title: "", period: "1405/06/31", months: 6, audited: false, published: "1405/07/30", income: sheetGrid(J("codal-fs-income.json"), /^IncomeStatement$/),
  balance: sheetGrid(J("codal-fs-balance.json"), /^BalanceSheet$/), cashflow: sheetGrid(J("codal-fs-cashflow.json"), /^CashFlow$/) };

describe("stored statement lines", () => {
  it("reads the price-independent lines in toman", () => {
    const f = fsLines(st);
    expect(f).toMatchObject({ period: "1405/06/31", months: 6, audited: false, revenue: 2509422184 * 1e5, netProfit: 591629286 * 1e5 });
    expect(f.assets! - f.liabilities!).toBeCloseTo(f.equity!, -6); // the balance sheet balances
  });
  it("ratios: part-year profit and sales are annualised, balances are not", () => {
    const f = fsLines(st); const price = 586, shares = 1_935_000_000_000; const r = fsRatios(f, price, shares);
    expect(r.pb!).toBeCloseTo((price * shares) / f.equity!, 10); expect(r.ps!).toBeCloseTo((price * shares) / (2 * f.revenue!), 10);
    expect(r.roe!).toBeCloseTo(((2 * f.netProfit!) / f.equity!) * 100, 10); expect(r.netMargin!).toBeCloseTo((f.netProfit! / f.revenue!) * 100, 10);
    expect(r.debtToEquity!).toBeCloseTo(f.liabilities! / f.equity!, 10);
    // the page's figures are the same numbers
    const k = keyFigures(st, price, shares); expect(k.pb).toBe(r.pb); expect(k.roe).toBe(r.roe); expect(k.annualisedFrom).toBe(6);
  });
  it("negative equity gives no P/B, ROE or debt ratio; a loss gives no P/E", () => {
    const r = fsRatios({ months: 12, revenue: 100, grossProfit: 10, operatingProfit: -5, netProfit: -20, assets: 80, equity: -10, liabilities: 90 }, 10, 5);
    expect(r).toMatchObject({ pb: null, roe: null, debtToEquity: null, pe: null }); expect(r.netMargin).toBeCloseTo(-20); expect(r.roa).toBeCloseTo(-25); expect(r.ps).toBeCloseTo(0.5);
  });
  it("Jalali dates become calendar days; anything else is refused", () => {
    expect(jalaliDay("1405/06/31")).toBe("2026-09-22"); expect(jalaliDay("1405/07/30 14:37:13")).toBe("2026-10-22");
    expect(jalaliDay("")).toBeNull(); expect(jalaliDay("2026-09-22")).toBeNull(); expect(jalaliDay("1405/13/01")).toBeNull();
  });
  it("a statement is stored only with an end date and readable lines", () => {
    expect(storable(st)).toMatchObject({ periodEnd: "2026-09-22", published: "2026-10-22", months: 6 });
    expect(storable({ ...st, period: "" })).toBeNull();
    expect(storable({ ...st, income: null, balance: null, cashflow: null })).toBeNull();
    expect(storable({ ...st, published: undefined })!.published).toBeNull();
  });
});

describe("fundamental screener metrics", () => {
  const f = { ...fsLines(st), periodEnd: "2026-09-22" }; const day = Date.parse("2026-12-23T00:00:00Z") / 1000;
  it("price-based ratios need a price and a share count; statement ratios do not", () => {
    const m = fundMetrics(f, 586, 1_935_000_000_000, day);
    expect(m.pb!).toBeCloseTo(3.03, 1); expect(m.roe!).toBeCloseTo(31.6, 0); expect(m.netMargin!).toBeCloseTo(23.6, 0); expect(m.fsAge).toBe(92);
    const none = fundMetrics(f, 0, 0, day); expect(none.pb).toBeUndefined(); expect(none.ps).toBeUndefined(); expect(none.roe).toBeCloseTo(m.roe!, 10);
  });
  it("a statement dated after the day asked for has no age (never used for the past)", () => {
    expect(fundMetrics(f, 586, 1e12, Date.parse("2026-09-01T00:00:00Z") / 1000).fsAge).toBeUndefined();
  });
  it("the metrics work in visual conditions and in code filters; a stock without a statement fails them", () => {
    const m = fundMetrics(f, 586, 1_935_000_000_000, day);
    const g = { op: "and" as const, items: [{ metric: "pb" as const, op: "<" as const, value: 5 }, { metric: "roe" as const, op: ">" as const, value: 25 }] };
    expect(matches(g, m)).toBe(true); expect(matches(g, {})).toBe(false);
    const code = compileFilter("roe > 20 && netMargin > 15 && debtEquity < 2 && fsAge < 400");
    expect(passes(code, m as Record<string, number | undefined>)).toBe(true); expect(passes(code, {})).toBe(false);
    for (const k of ["pb", "ps", "roe", "roa", "netMargin", "opMargin", "grossMargin", "debtEquity", "fsAge"]) expect(METRICS).toHaveProperty(k);
  });
});
