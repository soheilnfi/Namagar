import { describe, it, expect } from "vitest";
import { matches, countConds, computeMetrics, GroupS, type Group } from "@/lib/screener/eval";

describe("screener", () => {
  const m = { rsi14: 25, chg7d: 5, distSma50: -2 };
  it("and / or / nested", () => {
    const g: Group = { op: "and", items: [{ metric: "rsi14", op: "<", value: 30 }, { op: "or", items: [{ metric: "chg7d", op: ">", value: 10 }, { metric: "distSma50", op: "<", value: 0 }] }] };
    expect(matches(g, m)).toBe(true);
    expect(matches({ ...g, op: "and", items: [...g.items, { metric: "bubble", op: "<", value: 3 }] }, m)).toBe(false); // missing metric is false
    expect(countConds(g)).toBe(3);
  });
  it("rejects over-deep nesting", () => {
    let g: Group = { op: "and", items: [{ metric: "price", op: ">", value: 0 }] };
    for (let i = 0; i < 5; i++) g = { op: "and", items: [g] };
    expect(countConds(g)).toBe(Infinity);
  });
  it("validates input", () => { expect(GroupS.safeParse({ op: "xor", items: [] }).success).toBe(false); });
  it("computes changes and distances", () => {
    const c = Array.from({ length: 40 }, (_, i) => ({ t: i, o: 100 + i, h: 101 + i, l: 99 + i, c: 100 + i, v: i === 39 ? 300 : 100 }));
    const x = computeMetrics(c);
    expect(x.price).toBe(139); expect(x.chg1d).toBeCloseTo((1 / 138) * 100); expect(x.volRatio).toBe(3); expect(x.distSma200).toBeUndefined();
  });
});
