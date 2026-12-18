import { describe, it, expect, beforeAll } from "vitest";
import { positions, heldAt, csvCell, type Tx } from "@/lib/portfolio/calc";
import { seal, open } from "@/lib/server/crypto";

const t = (side: Tx["side"], qty: number, price: number, at: number, fee = 0): Tx => ({ id: String(at), symbol: "X", side, qty, price, fee, at });
describe("portfolio", () => {
  it("average cost and realized pnl", () => {
    const p = positions([t("buy", 10, 100, 1, 10), t("buy", 10, 200, 2), t("sell", 5, 300, 3, 5)]).get("X")!;
    expect(p.qty).toBe(15);
    expect(p.avgCost).toBeCloseTo(150.5);           // (1000+10+2000)/20
    expect(p.realized).toBeCloseTo(5 * 300 - 5 - 5 * 150.5);
  });
  it("selling everything resets the position", () => {
    const p = positions([t("buy", 2, 10, 1), t("sell", 2, 12, 2)]).get("X")!;
    expect(p.qty).toBe(0); expect(p.realized).toBe(4);
  });
  it("held quantity at a time", () => { expect(heldAt([t("buy", 3, 1, 1), t("sell", 1, 1, 5)], "X", 4)).toBe(3); });
  it("escapes formulas in csv", () => { expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)"); expect(csvCell('a,"b"')).toBe('"a,""b"""'); });
});
describe("encryption", () => {
  beforeAll(() => { process.env.PORTFOLIO_KEY = Buffer.alloc(32, 7).toString("base64"); });
  it("round-trips and binds to its row", () => {
    const b = seal({ a: 1 }, "row-1");
    expect(open(b, "row-1")).toEqual({ a: 1 });
    expect(() => open(b, "row-2")).toThrow();
    const bad = Buffer.from(b); bad[bad.length - 1] ^= 1; expect(() => open(bad, "row-1")).toThrow();
  });
});
