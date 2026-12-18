// Pure alert evaluation (spec §8). The worker feeds it prices; tests pin behaviour.
export type AlertKind = "cross_above" | "cross_below" | "pct_up" | "pct_down" | "bubble_above" | "bubble_below";
export const KIND_FA: Record<AlertKind, string> = {
  cross_above: "عبور به بالای", cross_below: "عبور به پایین", pct_up: "رشد روزانه بیش از", pct_down: "افت روزانه بیش از",
  bubble_above: "حباب بیشتر از", bubble_below: "حباب کمتر از",
};
export type AlertRow = { kind: AlertKind; value: number; repeat: boolean; cooldownSec: number; expiresAt: number | null; lastFiredAt: number | null; lastPrice: number | null };
export type Snapshot = { price: number; changePct: number; bubblePct?: number };

/** Returns true when the condition is met now. Crossing needs a previous price on the other side. */
export function conditionMet(a: AlertRow, s: Snapshot): boolean {
  const v = a.value;
  switch (a.kind) {
    case "cross_above": return a.lastPrice != null && a.lastPrice < v && s.price >= v;
    case "cross_below": return a.lastPrice != null && a.lastPrice > v && s.price <= v;
    case "pct_up": return s.changePct >= v;
    case "pct_down": return s.changePct <= -Math.abs(v);
    case "bubble_above": return s.bubblePct != null && s.bubblePct >= v;
    case "bubble_below": return s.bubblePct != null && s.bubblePct <= v;
  }
}
/** Should this alert fire now (condition + expiry + cooldown)? */
export function shouldFire(a: AlertRow, s: Snapshot, now: number): boolean {
  if (a.expiresAt && now > a.expiresAt) return false;
  if (a.lastFiredAt && now - a.lastFiredAt < a.cooldownSec) return false;
  return conditionMet(a, s);
}
