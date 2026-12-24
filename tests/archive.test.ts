import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { backfillRows, breadthLines, chainReturn, chainSectors, fromDb, tehranDay, wellCovered } from "../lib/tse/archive";

const sample = (f: string) => JSON.parse(readFileSync(`data/tse-sample/${f}`, "utf8"));
describe("board archive", () => {
  it("Tehran day rolls over at 20:30 UTC", () => {
    expect(tehranDay(new Date("2026-12-23T20:29:00Z"))).toBe("2026-12-23");
    expect(tehranDay(new Date("2026-12-23T20:31:00Z"))).toBe("2026-12-24");
  });
  it("backfill rows from the exchange's history: toman prices, client split by day, no queue", () => {
    const rows = backfillRows({ insCode: "46348559193224090", symbol: "فولاد", sector: "27", shares: 1e9 }, sample("daily-46348559193224090.json").closingPriceDaily, sample("clienttype-history-46348559193224090.json").clientType);
    const d = rows.find((r) => r.day === "2026-12-16")!;
    expect(d.close).toBe(600); expect(d.yesterday).toBe(595); expect(d.first).toBe(605); expect(d.trades).toBe(27583);
    expect(d.buyIVol).toBe(778248640); expect(d.sellICount).toBe(4263); expect(d.queue).toBeNull(); expect(d.levels).toEqual([]);
    expect(rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day) && r.close > 0)).toBe(true);
  });
  it("a stored row comes back with the board's derived figures", () => {
    const r = fromDb({ ins_code: "1", d: "2026-12-16", symbol: "فولاد", sector: "27", close: "600", yesterday: "595", last: "602", shares: "1000", buy_i_vol: "300", sell_i_vol: "100", buy_i_count: 3, sell_i_count: 2, buy_n_vol: "0", sell_n_vol: "200", queue: null, levels: [[10, 1, 599, 601, 2, 20]] });
    expect(r.date).toBe("2026-12-16"); expect(r.marketCap).toBe(600000); expect(r.netIndividual).toBe(200 * 600);
    expect(r.buyerPower).toBeCloseTo((300 / 3) / (100 / 2)); expect(r.closePct).toBeCloseTo((5 / 595) * 100); expect(r.queueKnown).toBe(false);
    expect(r.levels[0]).toEqual({ bidQty: 10, bidCount: 1, bid: 599, ask: 601, askCount: 2, askQty: 20 });
    expect(fromDb({ ins_code: "1", d: "2026-12-16", symbol: "x", close: 1, queue: -1, levels: null }).queue).toBe("sell");
  });
  it("forward return chains close ÷ reference price and ignores broken factors", () => {
    expect(chainReturn([1.05, 0.98])).toBeCloseTo(1.029);
    expect(chainReturn([1.05, NaN, 0])).toBeCloseTo(1.05);
  });
  it("advance/decline line and McClellan", () => {
    const days = Array.from({ length: 60 }, (_, i) => ({ up: i < 30 ? 80 : 20, down: i < 30 ? 20 : 80 }));
    const b = breadthLines(days);
    expect(b.adLine[0]).toBe(60); expect(b.adLine[29]).toBe(1800); expect(b.adLine[59]).toBe(0);
    expect(b.mcclellan[10]).toBeNaN(); expect(b.mcclellan[59]).toBeLessThan(0); // breadth turned down: the fast average is below the slow one
    expect(b.summation[59]).toBeLessThan(b.summation[40]);
  });
  it("McClellan is zero while breadth is steady and positive after it improves", () => {
    const flat = breadthLines(Array.from({ length: 50 }, () => ({ up: 60, down: 40 })));
    expect(flat.mcclellan[38]).toBeCloseTo(0, 9); expect(flat.mcclellan[49]).toBeCloseTo(0, 9); expect(flat.adLine[49]).toBe(1000);
    const turn = breadthLines(Array.from({ length: 60 }, (_, i) => ({ up: i < 45 ? 30 : 90, down: i < 45 ? 70 : 10 })));
    expect(turn.mcclellan[59]).toBeGreaterThan(0); expect(turn.net[59]).toBe(80);
    // a day on which nothing moved does not divide by zero
    expect(breadthLines([{ up: 0, down: 0 }]).adLine).toEqual([0]);
  });
  it("days with only a few archived stocks are left out of breadth", () => {
    const days = [{ d: "a", n: 1 }, { d: "b", n: 600 }, { d: "c", n: 310 }, { d: "d", n: 299 }];
    expect(wellCovered(days).map((x) => x.d)).toEqual(["b", "c"]);
    expect(wellCovered([{ n: 12 }, { n: 15 }])).toEqual([]); // never fewer than twenty stocks, however thin the archive
    expect(wellCovered([])).toEqual([]);
  });
  it("sector index chains daily changes and holds its level on a day without trades", () => {
    const s = chainSectors([{ d: "2026-01-01", sector: "27", chg: 0.1, value: 5 }, { d: "2026-01-02", sector: "27", chg: -0.5, value: 7 }, { d: "2026-01-01", sector: "34", chg: 0.02, value: 1 }]);
    expect(s.days).toEqual(["2026-01-01", "2026-01-02"]);
    const a = s.sectors.find((x) => x.sector === "27")!, b = s.sectors.find((x) => x.sector === "34")!;
    expect(a.values[0]).toBeCloseTo(110); expect(a.values[1]).toBeCloseTo(55); expect(a.value).toBe(7);
    expect(b.values).toEqual([102, 102]); expect(b.value).toBe(0);
    // rows may arrive in any order; the count of stocks is the last day's
    const r = chainSectors([{ d: "2026-01-02", sector: "27", chg: 0.5, value: 1, n: 9 }, { d: "2026-01-01", sector: "27", chg: 0.1, value: 1, n: 8 }]).sectors[0];
    expect(r.values[0]).toBeCloseTo(110); expect(r.values[1]).toBeCloseTo(165); expect(r.n).toBe(9);
  });
});
