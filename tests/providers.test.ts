import { describe, it, expect } from "vitest";
import { parseTgju } from "@/lib/market/providers/tgju";
import { parseTsetmc } from "@/lib/market/providers/tsetmc";

describe("providers", () => {
  it("parses tgju rows (rial → toman, oldest first)", () => {
    const rows = [
      ["2,554,250,000", "2,535,800,000", "2,554,500,000", "2,539,750,000", "<span>3100000</span>", "<span>0.12%</span>", "2026/12/17", "1405/09/26"],
      ["2,546,750,000", "2,535,100,000", "2,559,800,000", "2,536,650,000", "x", "y", "2026/12/16", "1405/09/25"],
    ];
    const c = parseTgju(rows);
    expect(c.map((x) => x.t)).toEqual([Date.UTC(2026, 11, 16) / 1000, Date.UTC(2026, 11, 17) / 1000]);
    expect(c[1]).toMatchObject({ o: 255425000, l: 253580000, h: 255450000, c: 253975000 });
  });
  it("parses tsetmc daily rows", () => {
    const c = parseTsetmc([{ dEven: 20261217, priceFirst: 5000, priceMax: 5100, priceMin: 4900, pClosing: 5050, qTotTran5J: 1000 }]);
    expect(c[0]).toEqual({ t: Date.UTC(2026, 11, 17) / 1000, o: 5000, h: 5100, l: 4900, c: 5050, v: 1000 });
  });
});

describe("tsetmc days without trades", () => {
  it("drops a day whose open, high and low are zero and fills a missing open from the close", () => {
    const c = parseTsetmc([
      { dEven: 20261221, priceFirst: 2854, priceMax: 3020, priceMin: 2848, pClosing: 2983, qTotTran5J: 10 },
      { dEven: 20261222, priceFirst: 0, priceMax: 0, priceMin: 0, pClosing: 2983, qTotTran5J: 0 },
      { dEven: 20261220, priceFirst: 0, priceMax: 3041, priceMin: 2867, pClosing: 2933, qTotTran5J: 5 },
    ]);
    expect(c.map((k) => [k.o, k.h, k.l, k.c])).toEqual([[2933, 3041, 2867, 2933], [2854, 3020, 2848, 2983]]);
  });
});
