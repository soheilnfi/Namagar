// Paper-trading rules as pure functions (spec §7): same fees and market rules as the backtester.
// Long only; Tehran exchange orders obey session hours, the daily price range and queues.
import { RULES, type Rules } from "../backtest/engine";

export type Quote = { price: number; market: Rules["market"]; open: boolean; queue: "buy" | "sell" | null; min?: number; max?: number };
export type OrderIn = { side: "buy" | "sell"; type: "market" | "limit"; qty: number; limit?: number };
export type Check = { ok: true; price: number; fee: number; total: number } | { ok: false; reason: string };

export const currencyOf = (quote: string) => (quote === "IRT" ? "IRT" : "USDT") as "IRT" | "USDT";

export function validate(o: OrderIn, q: Quote, cash: number, available: number): Check {
  const r = RULES[q.market];
  if (!(o.qty > 0) || !Number.isFinite(o.qty)) return { ok: false, reason: "مقدار نامعتبر است" };
  if (r.wholeUnits && !Number.isInteger(o.qty)) return { ok: false, reason: "در بورس تعداد سهم باید عدد صحیح باشد" };
  if (o.type === "limit") {
    if (!(o.limit! > 0)) return { ok: false, reason: "قیمت سفارش محدود لازم است" };
    if (q.market === "tse" && q.min && q.max && (o.limit! < q.min || o.limit! > q.max)) return { ok: false, reason: "قیمت بیرون از دامنه‌ی مجاز امروز است" };
  } else {
    if (q.market === "tse" && !q.open) return { ok: false, reason: "بازار بورس الان بسته است؛ سفارش محدود ثبت کنید" };
    if (o.side === "buy" && q.queue === "buy") return { ok: false, reason: "نماد در صف خرید است؛ سفارش خرید پر نمی‌شود" };
    if (o.side === "sell" && q.queue === "sell") return { ok: false, reason: "نماد در صف فروش است؛ سفارش فروش پر نمی‌شود" };
  }
  const base = o.type === "limit" ? o.limit! : o.side === "buy" ? q.price * (1 + r.slippage) : q.price * (1 - r.slippage);
  const price = q.market === "tse" ? Math.round(base) : base;
  if (o.side === "buy") {
    const fee = o.qty * price * r.buyFee; const total = o.qty * price + fee;
    if (total > cash + 1e-9) return { ok: false, reason: "موجودی کافی نیست" };
    return { ok: true, price, fee, total };
  }
  if (o.qty > available + 1e-9) return { ok: false, reason: "مقدار فروش از دارایی آزاد بیشتر است (فروش استقراضی ممکن نیست)" };
  const fee = o.qty * price * r.sellFee; return { ok: true, price, fee, total: o.qty * price - fee };
}

/** Whether a resting limit order fills at this quote, and at what price (the better of market and limit). */
export function limitFill(side: "buy" | "sell", limit: number, q: Quote): number | null {
  if (q.market === "tse" && (!q.open || (side === "buy" && q.queue === "buy") || (side === "sell" && q.queue === "sell"))) return null;
  if (side === "buy" && q.price <= limit) return q.price;
  if (side === "sell" && q.price >= limit) return q.price;
  return null;
}
