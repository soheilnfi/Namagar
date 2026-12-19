// Pure alert evaluation (spec §8). The worker feeds it prices; tests pin behaviour.
export const ALERT_KINDS = ["cross_above", "cross_below", "pct_up", "pct_down", "bubble_above", "bubble_below", "queue_buy", "queue_sell", "inflow_above", "outflow_above",
  "in_range", "limit_up", "limit_down", "spread", "funding",
  "indicator", "line", "pattern", "volume_spike", "script",
  "codal", "option_expiry",
  "pnl_above", "pnl_below", "holding_loss", "overweight", "screener"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
/** Kinds evaluated from candles or other data in the worker (lib/alerts/advanced), not from the price snapshot alone. */
export const CANDLE_KINDS: AlertKind[] = ["indicator", "line", "pattern", "volume_spike", "script"];
export const PORTFOLIO_KINDS: AlertKind[] = ["pnl_above", "pnl_below", "holding_loss", "overweight"];
export const GROUPS: { fa: string; kinds: AlertKind[] }[] = [
  { fa: "قیمت", kinds: ["cross_above", "cross_below", "in_range", "pct_up", "pct_down", "limit_up", "limit_down"] },
  { fa: "تکنیکال", kinds: ["indicator", "line", "pattern", "script"] },
  { fa: "تابلوی بورس", kinds: ["queue_buy", "queue_sell", "inflow_above", "outflow_above", "volume_spike"] },
  { fa: "رویداد", kinds: ["codal", "option_expiry"] },
  { fa: "بین‌بازاری", kinds: ["bubble_above", "bubble_below", "spread", "funding"] },
  { fa: "پرتفوی", kinds: ["pnl_above", "pnl_below", "holding_loss", "overweight"] },
  { fa: "فیلتر بازار", kinds: ["screener"] },
];
/** Kinds that only make sense for Tehran Stock Exchange symbols (need the market-watch snapshot). */
export const TSE_KINDS: AlertKind[] = ["queue_buy", "queue_sell", "inflow_above", "outflow_above"];
export const KIND_FA: Record<AlertKind, string> = {
  cross_above: "عبور به بالای", cross_below: "عبور به پایین", pct_up: "رشد روزانه بیش از", pct_down: "افت روزانه بیش از",
  bubble_above: "حباب بیشتر از", bubble_below: "حباب کمتر از",
  queue_buy: "تشکیل صف خرید", queue_sell: "تشکیل صف فروش", inflow_above: "ورود پول حقیقی بیش از", outflow_above: "خروج پول حقیقی بیش از",
  in_range: "ورود به بازه‌ی", limit_up: "رسیدن به سقف دامنه", limit_down: "رسیدن به کف دامنه", spread: "اختلاف قیمت بین صرافی‌ها بیش از", funding: "نرخ فاندینگ (قدر مطلق) بیش از",
  indicator: "شرط اندیکاتور", line: "برخورد با خط رسم‌شده", pattern: "الگوی کندلی", volume_spike: "حجم غیرعادی (چند برابر میانگین ۲۰ روز)", script: "هشدار اسکریپت",
  codal: "اطلاعیه‌ی تازه‌ی کدال", option_expiry: "روز مانده به سررسید آپشن",
  screener: "ورود یا خروج نماد از نتیجه‌ی فیلتر", pnl_above: "سود کل پرتفوی بیش از", pnl_below: "زیان کل پرتفوی بیش از", holding_loss: "زیان یک دارایی بیش از", overweight: "وزن یک دارایی بیش از",
};
export type AlertRow = { kind: AlertKind; value: number; repeat: boolean; cooldownSec: number; expiresAt: number | null; lastFiredAt: number | null; lastPrice: number | null };
export type AlertRow2 = AlertRow & { params?: Record<string, unknown> };
export type Snapshot = { price: number; changePct: number; bubblePct?: number; queue?: "buy" | "sell" | null; netIndividual?: number;
  maxAllowed?: number; minAllowed?: number; spreadPct?: number; fundingPct?: number };

/** Returns true when the condition is met now. Crossing needs a previous price on the other side. */
export function conditionMet(a: AlertRow2, s: Snapshot): boolean {
  const v = a.value;
  switch (a.kind) {
    case "in_range": { const hi = Number(a.params?.hi); const lo = Math.min(v, hi), up = Math.max(v, hi);
      return a.lastPrice != null && (a.lastPrice < lo || a.lastPrice > up) && s.price >= lo && s.price <= up; }
    case "limit_up": return !!s.maxAllowed && s.price >= s.maxAllowed;
    case "limit_down": return !!s.minAllowed && s.price <= s.minAllowed;
    case "spread": return s.spreadPct != null && Math.abs(s.spreadPct) >= v;
    case "funding": return s.fundingPct != null && Math.abs(s.fundingPct) >= v;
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
    default: return false; // candle, event and portfolio kinds are evaluated in lib/alerts/advanced
  }
}
/** Should this alert fire now (condition + expiry + cooldown)? */
export function shouldFire(a: AlertRow2, s: Snapshot, now: number): boolean {
  if (a.expiresAt && now > a.expiresAt) return false;
  if (a.lastFiredAt && now - a.lastFiredAt < a.cooldownSec) return false;
  return conditionMet(a, s);
}
