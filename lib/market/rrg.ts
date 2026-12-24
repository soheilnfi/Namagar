// Relative rotation: where each member of a group stands against a benchmark, and which way it is moving.
// The well-known "RRG" lines are a vendor's unpublished formula; ours is deliberately simple and stated on the page:
//   relative price   = member ÷ benchmark
//   relative strength = 100 × (average of the last `fast` relative prices ÷ average of the last `slow`)
//   momentum          = 100 × (relative strength today ÷ relative strength `mom` days ago)
// Above 100 on the first axis: the member has lately done better against the benchmark than over the longer window.
// Above 100 on the second: that advantage is growing. A description of the past, not a forecast.
export type RrgParams = { fast: number; slow: number; mom: number };
export type RrgPoint = { ratio: number; momentum: number };
export type Quadrant = "leading" | "weakening" | "lagging" | "improving";
export const RRG_PRESETS: Record<"short" | "mid" | "long", RrgParams> = { short: { fast: 5, slow: 20, mom: 5 }, mid: { fast: 10, slow: 30, mom: 10 }, long: { fast: 20, slow: 60, mom: 15 } };
export const QUADRANT_FA: Record<Quadrant, string> = { leading: "پیشرو", weakening: "رو به ضعف", lagging: "عقب‌مانده", improving: "رو به بهبود" };
/** Days of shared history one reading needs. */
export const rrgNeed = (p: RrgParams) => p.slow + p.mom;
export const quadrantOf = (p: RrgPoint): Quadrant => (p.ratio >= 100 ? (p.momentum >= 100 ? "leading" : "weakening") : p.momentum >= 100 ? "improving" : "lagging");

const sma = (v: number[], n: number) => { let s = 0; return v.map((x, i) => { s += x; if (i >= n) s -= v[i - n]; return i >= n - 1 ? s / n : NaN; }); };
/** The last `tail` readings, oldest first. `member` and `bench` are aligned by position; a position where either has
 *  no price is skipped. Empty when the shared history is shorter than rrgNeed. */
export function rrg(member: (number | null)[], bench: (number | null)[], p: RrgParams, tail = 8): RrgPoint[] {
  const rs: number[] = [];
  for (let i = 0; i < Math.min(member.length, bench.length); i++) { const a = member[i], b = bench[i]; if (a != null && b != null && a > 0 && b > 0) rs.push(a / b); }
  if (rs.length < rrgNeed(p)) return [];
  const f = sma(rs, p.fast), s = sma(rs, p.slow); const ratio = rs.map((_, i) => (100 * f[i]) / s[i]);
  const out: RrgPoint[] = [];
  for (let i = p.slow - 1 + p.mom; i < rs.length; i++) out.push({ ratio: ratio[i], momentum: (100 * ratio[i]) / ratio[i - p.mom] });
  return out.slice(-Math.max(1, tail));
}
/** Shared history of a member with the benchmark, in days (what `rrg` will actually use). */
export const rrgHave = (member: (number | null)[], bench: (number | null)[]) => { let n = 0; for (let i = 0; i < Math.min(member.length, bench.length); i++) if ((member[i] ?? 0) > 0 && (bench[i] ?? 0) > 0) n++; return n; };
