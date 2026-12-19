// Pure alert evaluation (spec §8). The worker feeds it prices; tests pin behaviour.
export type AlertKind = "cross_above" | "cross_below" | "pct_up" | "pct_down" | "bubble_above" | "bubble_below" | "queue_buy" | "queue_sell" | "inflow_above" | "outflow_above";
export const ALERT_KINDS = ["cross_above", "cross_below", "pct_up", "pct_down", "bubble_above", "bubble_below", "queue_buy", "queue_sell", "inflow_above", "outflow_above"] as const;
/** Kinds that only make sense for Tehran Stock Exchange symbols (need the market-watch snapshot). */
export const TSE_KINDS: AlertKind[] = ["queue_buy", "queue_sell", "inflow_above", "outflow_above"];
export const KIND_FA: Record<AlertKind, string> = {
  cross_above: "عبور به بالای", cross_below: "عبور به پایین", pct_up: "رشد روزانه بیش از", pct_down: "افت روزانه بیش از",
  bubble_above: "حباب بیشتر از", bubble_below: "حباب کمتر از",
  queue_buy: "تشکیل صف خرید", queue_sell: "تشکیل صف فروش", inflow_above: "ورود پول حقیقی بیش از", outflow_above: "خروج پول حقیقی بیش از",
};
export type AlertRow = { kind: AlertKind; value: number; repeat: boolean; cooldownSec: number; expiresAt: number | null; lastFiredAt: number | null; lastPrice: number | null };
export type Snapshot = { price: number; changePct: number; bubblePct?: number; queue?: "buy" | "sell" | null; netIndividual?: number };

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
    case "queue_buy": return s.queue === "buy";
    case "queue_sell": return s.queue === "sell";
    case "inflow_above": return s.netIndividual != null && s.netIndividual >= Math.abs(v) * 1e9;
    case "outflow_above": return s.netIndividual != null && s.netIndividual <= -Math.abs(v) * 1e9;
  }
}
/** Should this alert fire now (condition + expiry + cooldown)? */
export function shouldFire(a: AlertRow, s: Snapshot, now: number): boolean {
  if (a.expiresAt && now > a.expiresAt) return false;
  if (a.lastFiredAt && now - a.lastFiredAt < a.cooldownSec) return false;
  return conditionMet(a, s);
}
