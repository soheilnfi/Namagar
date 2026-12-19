// Idea outcome tracking: compares a published target/stop with the prices that came after it.
// Conservative by design: a bar that touches both target and stop counts as the stop.
import type { Candle } from "../market/types";

export type Dir = "long" | "short" | "neutral";
export type Outcome = { status: "open" | "target" | "stop" | "expired"; at?: number; price?: number };

export function resolve(dir: Dir, entry: number, target: number | null, stop: number | null, createdAt: number, horizonAt: number, candles: Candle[], now: number): Outcome {
  const after = candles.filter((c) => c.t >= createdAt);
  for (const c of after) {
    if (c.t > horizonAt) break;
    if (dir === "long") {
      const hitS = stop != null && c.l <= stop, hitT = target != null && c.h >= target;
      if (hitS) return { status: "stop", at: c.t, price: stop! };
      if (hitT) return { status: "target", at: c.t, price: target! };
    } else if (dir === "short") {
      const hitS = stop != null && c.h >= stop, hitT = target != null && c.l <= target;
      if (hitS) return { status: "stop", at: c.t, price: stop! };
      if (hitT) return { status: "target", at: c.t, price: target! };
    }
  }
  if (now >= horizonAt) {
    const last = [...after].reverse().find((c) => c.t <= horizonAt) ?? after[after.length - 1];
    return { status: "expired", at: horizonAt, price: last?.c ?? entry };
  }
  return { status: "open" };
}

/** Return of an idea in its own direction, in percent. */
export const ideaReturn = (dir: Dir, entry: number, exit: number) => (dir === "short" ? (entry / exit - 1) * 100 : dir === "long" ? (exit / entry - 1) * 100 : 0);

/** Lower bound of the Wilson interval: ranks analysts by hit rate without rewarding tiny samples. */
export function wilson(hits: number, n: number, z = 1.96) {
  if (!n) return 0; const p = hits / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
}

/** Validate target/stop against the entry and direction. Returns an error or null. */
export function levelsError(dir: Dir, entry: number, target: number | null, stop: number | null): string | null {
  if (dir === "neutral") return target != null || stop != null ? "تحلیل خنثی هدف و حد ضرر ندارد" : null;
  if (target == null || stop == null) return "برای تحلیل صعودی یا نزولی، هدف و حد ضرر لازم است";
  const far = (x: number) => x <= 0 || x > entry * 10 || x < entry / 10;
  if (far(target) || far(stop)) return "هدف یا حد ضرر با قیمت فعلی فاصله‌ی غیرعادی دارد";
  if (dir === "long" && !(target > entry && stop < entry)) return "در تحلیل صعودی، هدف باید بالای قیمت فعلی و حد ضرر پایین آن باشد";
  if (dir === "short" && !(target < entry && stop > entry)) return "در تحلیل نزولی، هدف باید پایین قیمت فعلی و حد ضرر بالای آن باشد";
  return null;
}
