import { describe, expect, it } from "vitest";
import { LIBRARY, compute } from "../lib/chart/library";
import { transform, TYPE_FA, renko, pnf, lineBreak, kagi } from "../lib/chart/transforms";
import { candlePatterns, chartPatterns, divergences, zones, trendlines, pivots, hitRate } from "../lib/chart/patterns";
import { parseFormula, evalFormula, symbolsOf } from "../lib/chart/formula";
import type { Candle } from "../lib/market/types";

// deterministic pseudo-random walk
function walk(n: number, seed = 7): Candle[] {
  let s = seed, p = 100; const out: Candle[] = [];
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const o = p; const c = Math.max(1, o * (1 + (r() - 0.5) * 0.04)); const h = Math.max(o, c) * (1 + r() * 0.01); const l = Math.min(o, c) * (1 - r() * 0.01);
    out.push({ t: 1_700_000_000 + i * 86400, o, h, l, c, v: 1000 + r() * 500 }); p = c;
  }
  return out;
}
const C = walk(400);

describe("indicator library", () => {
  it("has 60+ indicators with unique ids", () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(60);
    expect(new Set(LIBRARY.map((i) => i.id)).size).toBe(LIBRARY.length);
  });
  it.each(LIBRARY.map((i) => [i.id]))("%s computes aligned, finite output", (id) => {
    const out = compute(id, C)!;
    expect(out.lines.length).toBeGreaterThan(0);
    for (const l of out.lines) {
      expect(l.values.length).toBe(C.length);
      expect(l.values.slice(-50).some((v) => Number.isFinite(v))).toBe(true);
      expect(l.values.every((v) => Number.isNaN(v) || Number.isFinite(v))).toBe(true);
    }
  });
  it("survives tiny inputs", () => { for (const i of LIBRARY) expect(() => compute(i.id, C.slice(0, 3))).not.toThrow(); });
  it("RSI stays in 0..100 and SMA matches a hand calc", () => {
    const rsi = compute("rsi", C)!.lines[0].values.filter(Number.isFinite); expect(Math.min(...rsi)).toBeGreaterThanOrEqual(0); expect(Math.max(...rsi)).toBeLessThanOrEqual(100);
    const sma = compute("sma", C, { length: 5 })!.lines[0].values; const hand = C.slice(10, 15).reduce((a, k) => a + k.c, 0) / 5; expect(sma[14]).toBeCloseTo(hand, 8);
  });
});

describe("chart type transforms", () => {
  it.each(Object.keys(TYPE_FA).map((t) => [t]))("%s produces valid bars", (t) => {
    const v = transform(t as never, C); expect(v.length).toBeGreaterThan(0);
    for (const b of v) { expect(b.h).toBeGreaterThanOrEqual(Math.max(b.o, b.c) - 1e-9); expect(b.l).toBeLessThanOrEqual(Math.min(b.o, b.c) + 1e-9); }
  });
  it("renko bricks are exactly one box tall", () => { for (const b of renko(C, 2)) expect(Math.abs(b.c - b.o)).toBeCloseTo(2, 9); });
  it("line break and kagi alternate sensibly", () => { expect(lineBreak(C).length).toBeLessThan(C.length); expect(kagi(C, 3).length).toBeGreaterThan(1); });
  it("P&F columns alternate direction", () => { const p = pnf(C, 1); for (let i = 1; i < p.length; i++) expect(p[i].dir).not.toBe(p[i - 1].dir); });
  it("does not hang on flat or zero-range data", () => { const flat = C.map((k) => ({ ...k, o: 5, h: 5, l: 5, c: 5 })); for (const t of Object.keys(TYPE_FA)) expect(() => transform(t as never, flat)).not.toThrow(); });
});

describe("pattern detection", () => {
  it("finds a bullish engulfing", () => {
    const base = walk(30, 3).map((k, i) => ({ ...k, o: 100 - i * 0.5, c: 99.6 - i * 0.5, h: 100.2 - i * 0.5, l: 99.3 - i * 0.5 }));
    const p = base[base.length - 1]; base.push({ t: p.t + 86400, o: p.c - 0.1, c: p.o + 1.5, h: p.o + 1.6, l: p.c - 0.2, v: 1 });
    expect(candlePatterns(base).some((h) => h.kind === "bull_engulf" && h.i === base.length - 1)).toBe(true);
  });
  it("returns confidences in 0..1 and sane zones/lines", () => {
    for (const h of [...candlePatterns(C), ...chartPatterns(C)]) { expect(h.conf).toBeGreaterThanOrEqual(0); expect(h.conf).toBeLessThanOrEqual(1); }
    const z = zones(C); expect(z.length).toBeLessThanOrEqual(6); for (const x of z) expect(x.touches).toBeGreaterThanOrEqual(2);
    for (const l of trendlines(C)) expect(l.i2).toBeGreaterThan(l.i1);
    const { hi, lo } = pivots(C); expect(hi.length + lo.length).toBeGreaterThan(5);
    for (const d of divergences(C)) expect(d.i2).toBeGreaterThan(d.i1);
    const rates = hitRate(C, candlePatterns(C)); for (const r of rates.values()) expect(r.ok).toBeLessThanOrEqual(r.n);
  });
});

describe("formula symbols", () => {
  it("parses arithmetic with precedence", () => {
    const n = parseFormula("=(XAUUSD*USDTIRT)/31.1035 - 2"); expect([...symbolsOf(n)].sort()).toEqual(["USDTIRT", "XAUUSD"]);
    const a = walk(5, 1), b = walk(5, 2);
    const out = evalFormula(parseFormula("=A_X1/B_X2*2"), { A_X1: a, B_X2: b }); expect(out[2].c).toBeCloseTo((a[2].c / b[2].c) * 2, 9);
  });
  it("rejects code and junk", () => {
    for (const bad of ["=process.exit()", "=A+", "=(A", "=", "=a;b", "=A$"]) expect(() => parseFormula(bad)).toThrow();
  });
  it("keeps only bars present in every series", () => {
    const a = walk(10, 1), b = walk(10, 2).filter((_, i) => i % 2 === 0);
    expect(evalFormula(parseFormula("=AAA-BBB"), { AAA: a, BBB: b }).length).toBe(5);
  });
});
