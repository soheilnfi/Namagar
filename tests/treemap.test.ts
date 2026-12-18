import { describe, it, expect } from "vitest";
import { squarify } from "@/lib/tse/treemap";
import { parseMarketWatch, parseClientTypeAll, flow, parseCodal } from "@/lib/tse/parse";
import { readFileSync } from "node:fs";

describe("treemap", () => {
  it("fills the box with areas proportional to values", () => {
    const r = squarify([6, 6, 4, 3, 2, 2, 1].map((v, i) => ({ v, d: i })), { x: 0, y: 0, w: 6, h: 4 });
    expect(r).toHaveLength(7);
    for (const t of r) expect(t.w * t.h).toBeCloseTo([6, 6, 4, 3, 2, 2, 1][t.d], 6);
    expect(r.reduce((s, t) => s + t.w * t.h, 0)).toBeCloseTo(24, 6);
    for (const t of r) { expect(t.x + t.w).toBeLessThanOrEqual(6 + 1e-9); expect(t.y + t.h).toBeLessThanOrEqual(4 + 1e-9); }
  });
});
describe("tsetmc sample", () => {
  const mw = parseMarketWatch(JSON.parse(readFileSync("data/tse-sample/marketwatch.json", "utf8")));
  const f = mw.find((r) => r.symbol === "فولاد")!;
  it("parses a stock row (rial → toman)", () => {
    expect(f.insCode).toBe("46348559193224090"); expect(f.kind).toBe("stock"); expect(f.close).toBe(600); expect(f.yesterday).toBe(595);
    expect(f.levels[0]).toMatchObject({ bid: 588, ask: 591 }); expect(f.sectorName).toBe("فلزات اساسی");
  });
  it("money flow from client types", () => {
    const ct = parseClientTypeAll(JSON.parse(readFileSync("data/tse-sample/clienttype-all.json", "utf8")));
    expect(ct.size).toBeGreaterThan(100);
    const c = { insCode: "x", buyIVol: 100, sellIVol: 50, buyNVol: 0, sellNVol: 50, buyICount: 10, sellICount: 10, buyNCount: 0, sellNCount: 1 };
    const fl = flow(c, 10); expect(fl.netIndividual).toBe(500); expect(fl.buyerPower).toBe(2);
  });
  it("parses codal letters", () => {
    const l = parseCodal(JSON.parse(readFileSync("data/tse-sample/codal-foolad.json", "utf8")));
    expect(l.length).toBeGreaterThan(5); expect(l[0].url.startsWith("https://codal.ir/")).toBe(true);
  });
});
