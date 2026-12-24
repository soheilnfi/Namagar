import { describe, it, expect } from "vitest";
import { bs } from "../lib/options/bs";
import { markOf, volSurface, type ChainRow } from "../lib/options/surface";

const S = 1000, r = 0.3;
// a chain priced from a known surface: volatility falls with the strike (skew) and rises with time
const sig = (k: number, days: number) => 0.5 - 0.2 * (k / S - 1) + days / 3650;
const mk = (type: "call" | "put", k: number, exp: string, days: number, o: Partial<ChainRow> = {}): ChainRow =>
  ({ type, k, exp, days, close: bs({ S, K: k, T: days / 365, r, sigma: sig(k, days), kind: type }).price, vol: 100, bid: 0, ask: 0, ...o });
const chain = (["1405/10/20", "1405/12/20"] as const).flatMap((exp, e) => [800, 900, 1000, 1100, 1200].flatMap((k) => [mk("call", k, exp, 30 + 60 * e), mk("put", k, exp, 30 + 60 * e)]));

describe("implied-volatility surface", () => {
  it("recovers the volatility each contract was priced with", () => {
    const s = volSurface(chain, S, r);
    expect(s.strikes).toEqual([800, 900, 1000, 1100, 1200]); expect(s.expiries.map((e) => [e.exp, e.days])).toEqual([["1405/10/20", 30], ["1405/12/20", 90]]);
    s.strikes.forEach((k, i) => s.expiries.forEach((e, j) => expect(s.cells[i][j]!.iv).toBeCloseTo(sig(k, e.days), 3)));
    expect(s.n).toBe(10); expect(s.min).toBeCloseTo(sig(1200, 30), 3); expect(s.max).toBeCloseTo(sig(800, 90), 3);
  });
  it("reads each strike from its out-of-the-money side", () => {
    const s = volSurface(chain, S, r);
    expect(s.cells[0][0]!.kind).toBe("put"); expect(s.cells[4][0]!.kind).toBe("call"); expect(s.cells[2][0]!.kind).toBe("call"); // at the money: the call
  });
  it("at-the-money level and skew per expiry", () => {
    const e = volSurface(chain, S, r).expiries[0];
    expect(e.atmStrike).toBe(1000); expect(e.atm!).toBeCloseTo(sig(1000, 30), 3); expect(e.skew!).toBeCloseTo(sig(900, 30) - sig(1100, 30), 3);
  });
  it("between two strikes the level is read on the line joining them; across a wide gap it is not read at all", () => {
    const rows = [mk("put", 880, "e", 30), mk("call", 980, "e", 30), mk("call", 1080, "e", 30), mk("call", 1180, "e", 30)];
    const e = volSurface(rows, S, r).expiries[0];
    expect(e.atm!).toBeCloseTo(sig(1000, 30), 3); expect(e.atmStrike).toBe(980); expect(e.skew!).toBeCloseTo(sig(900, 30) - sig(1100, 30), 3); // the test surface is linear in the strike
    const wide = volSurface([mk("put", 700, "e", 30), mk("call", 1000, "e", 30), mk("call", 1300, "e", 30)], S, r).expiries[0];
    expect(wide.skew).toBeNull(); expect(wide.atm!).toBeCloseTo(sig(1000, 30), 3);
  });
  it("falls back to the other side, then to the order book, and leaves unreadable cells empty", () => {
    const rows = chain.filter((o) => !(o.exp === "1405/10/20" && o.k === 800 && o.type === "put")) // only the in-the-money call is left at 800
      .map((o) => (o.exp === "1405/10/20" && o.k === 1100 && o.type === "call" ? { ...o, vol: 0, bid: o.close * 0.98, ask: o.close * 1.02 } : o)) // no trade: two-sided book
      .map((o) => (o.exp === "1405/12/20" && o.k === 1200 ? { ...o, vol: 0 } : o)); // no trade and no book
    const s = volSurface(rows, S, r);
    expect(s.cells[0][0]).toMatchObject({ kind: "call", quoted: false }); expect(s.cells[0][0]!.iv).toBeCloseTo(sig(800, 30), 2);
    expect(s.cells[3][0]).toMatchObject({ kind: "call", quoted: true }); expect(s.cells[3][0]!.iv).toBeCloseTo(sig(1100, 30), 1);
    expect(s.cells[4][1]).toBeNull(); expect(s.n).toBe(9);
  });
  it("a price outside the no-arbitrage bounds is not a volatility; empty strikes and expiries are dropped", () => {
    const rows = [mk("call", 1000, "1405/10/20", 30), mk("call", 1300, "1405/10/20", 30, { close: 2000 }), mk("put", 700, "1405/11/20", 60, { vol: 0 })];
    const s = volSurface(rows, S, r);
    expect(s.strikes).toEqual([1000]); expect(s.expiries.map((e) => e.exp)).toEqual(["1405/10/20"]); expect(s.cells).toHaveLength(1);
    expect(volSurface(rows, 0, r).n).toBe(0);
  });
  it("mark: the close when traded, the mid of a two-sided book otherwise", () => {
    expect(markOf({ close: 50, vol: 10, bid: 40, ask: 44 })).toEqual({ price: 50, quoted: false });
    expect(markOf({ close: 50, vol: 0, bid: 40, ask: 44 })).toEqual({ price: 42, quoted: true });
    expect(markOf({ close: 50, vol: 0, bid: 40, ask: 0 })).toBeNull();
  });
});
