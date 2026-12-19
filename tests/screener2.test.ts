import { describe, it, expect } from "vitest";
import { compileFilter, passes, evalFilter, countCompares, CodeError, tseVars, candleVars } from "../lib/screener/code";
import { prepare, rowMatches } from "../lib/screener/server";

const v = { pl: 110, py: 100, tvol: 5e6, bvol: 1e6, "ct.Buy_I_Volume": 4e6, "ct.Sell_I_Volume": 1e6, rsi14: 28, volRatio: 2.5 };
describe("code filters", () => {
  it("product names and logic words", () => {
    expect(passes(compileFilter("rsi14 < 30 and volRatio > 2"), v)).toBe(true);
    expect(passes(compileFilter("rsi14 < 30 and not (volRatio > 2)"), v)).toBe(false);
    expect(passes(compileFilter("rsi14 > 50 or volRatio > 2"), v)).toBe(true);
  });
  it("tsetmc style", () => {
    expect(passes(compileFilter("(pl)>(py) && (tvol)>2*(bvol) && (ct.Buy_I_Volume)>(ct.Sell_I_Volume)"), v)).toBe(true);
    expect(passes(compileFilter("true==((pl)>(py))"), v)).toBe(true);
    expect(passes(compileFilter("// comment\n(pl)<(py)"), v)).toBe(false);
  });
  it("arithmetic, precedence, functions", () => {
    expect(evalFilter(compileFilter("1 + 2 * 3"), {})).toBe(7);
    expect(evalFilter(compileFilter("-(2 - 5) * 2"), {})).toBe(6);
    expect(evalFilter(compileFilter("max(1, abs(-7), 3)"), {})).toBe(7);
    expect(passes(compileFilter("between(rsi14, 20, 30)"), v)).toBe(true);
    expect(evalFilter(compileFilter("1/0"), {})).toBeNaN();
  });
  it("missing data makes comparisons false, also !=", () => {
    expect(passes(compileFilter("pe < 5"), v)).toBe(false);
    expect(passes(compileFilter("pe != 5"), v)).toBe(false);
    expect(passes(compileFilter("!(pe < 5)"), v)).toBe(true);
  });
  it("rejects unknown names, functions and garbage with Persian errors", () => {
    expect(() => compileFilter("constructor > 1")).toThrow(CodeError);
    expect(() => compileFilter("alert(1)")).toThrow(/تابع ناشناخته/);
    expect(() => compileFilter("pl > ")).toThrow(CodeError);
    expect(() => compileFilter("pl > 1 )")).toThrow(/اضافه/);
    expect(() => compileFilter("x".repeat(4000))).toThrow(/طولانی/);
    expect(() => compileFilter("(".repeat(60) + "1" + ")".repeat(60))).toThrow(/تودرتو/);
    expect(() => compileFilter("pl.__proto__ > 1")).toThrow(CodeError);
  });
  it("case-insensitive variable names map to the canonical name", () => {
    expect(passes(compileFilter("PL > PY"), v)).toBe(true);
  });
  it("counts comparisons", () => { expect(countCompares(compileFilter("a1 > 1".replace("a1", "pl") + " && (py < 2 || tvol >= 3)"))).toBe(3); });
  it("variables from a market-watch row and candles", () => {
    const t = tseVars({ last: 10, close: 9, yesterday: 8, first: 8, low: 8, high: 10, maxAllowed: 10, minAllowed: 7, volume: 1, value: 1, trades: 1, shares: 1, marketCap: 1, eps: null, pe: null, lastPct: 25, closePct: 12.5,
      levels: [{ bidQty: 5, bidCount: 1, bid: 10, ask: 0, askCount: 0, askQty: 0 }], buyIVol: 1, buyNVol: 0, sellIVol: 0, sellNVol: 0, buyICount: 1, buyNCount: 0, sellICount: 0, sellNCount: 0 });
    expect(t.qd1).toBe(5); expect(t.eps).toBeUndefined();
    expect(candleVars([{ o: 1, h: 2, l: 1, c: 2, v: 3 }, { o: 2, h: 3, l: 2, c: 3, v: 4 }]).pcp).toBe(50);
  });
  it("definition combines visual group, code and markets", () => {
    const f = prepare({ group: { op: "and", items: [{ metric: "rsi14", op: "<", value: 30 }] }, markets: ["stock"], code: "volRatio > 2" });
    expect(f.conditions).toBe(2);
    expect(rowMatches(f, { market: "stock", m: { rsi14: 28, volRatio: 3 }, v: {} })).toBe(true);
    expect(rowMatches(f, { market: "crypto", m: { rsi14: 28, volRatio: 3 }, v: {} })).toBe(false);
    expect(rowMatches(f, { market: "stock", m: { rsi14: 28, volRatio: 1 }, v: {} })).toBe(false);
  });
});
