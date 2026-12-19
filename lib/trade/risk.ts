// Pre-trade checks (spec §13): run in the trade service before anything is sent to an exchange.
import type { OrderReq } from "./types";

export type Settings = { max_order: Record<string, number>; confirm_above: Record<string, number>; daily_loss: Record<string, number>; sell_only: boolean; automation_halted: boolean; locked_until: string | null; lock_reason: string | null };
export const DEFAULT_SETTINGS: Settings = { max_order: { IRT: 500_000_000, USDT: 5000 }, confirm_above: { IRT: 100_000_000, USDT: 1000 }, daily_loss: { IRT: 50_000_000, USDT: 500 }, sell_only: false, automation_halted: false, locked_until: null, lock_reason: null };
export const BAND = 0.1; // limit prices further than ±10% from the last price are refused (fat-finger guard)

export type Check = { ok: true; value: number; needsConfirm: boolean } | { ok: false; error: string };
export function checkOrder(o: Pick<OrderReq, "side" | "type" | "qty" | "price">, last: number, quote: string, s: Settings, ctx: { automated: boolean; confirmed: boolean; halted: boolean; now?: number }): Check {
  if (ctx.halted) return { ok: false, error: "معامله توسط مدیر سامانه موقتاً متوقف شده است" };
  if (s.locked_until && Date.parse(s.locked_until) > (ctx.now ?? Date.now())) return { ok: false, error: `معامله موقتاً قفل است: ${s.lock_reason ?? "رفتار غیرعادی"}` };
  if (ctx.automated && s.automation_halted) return { ok: false, error: "سفارش‌های خودکار با کلید توقف متوقف شده‌اند" };
  if (!(o.qty > 0) || !Number.isFinite(o.qty)) return { ok: false, error: "مقدار نامعتبر است" };
  if (s.sell_only && o.side === "buy") return { ok: false, error: "حالت فقط‌فروش فعال است" };
  if (!(last > 0)) return { ok: false, error: "قیمت لحظه‌ای در دسترس نیست" };
  if (o.type === "limit") {
    if (!(o.price! > 0)) return { ok: false, error: "قیمت سفارش محدود لازم است" };
    if (Math.abs(o.price! / last - 1) > BAND) return { ok: false, error: `قیمت سفارش بیش از ${BAND * 100}٪ با قیمت لحظه‌ای فاصله دارد` };
  }
  const value = o.qty * (o.type === "limit" ? o.price! : last);
  const max = s.max_order[quote]; if (max != null && value > max) return { ok: false, error: `ارزش سفارش از سقف هر سفارش (${max.toLocaleString("fa-IR")} ${quote === "IRT" ? "تومان" : "تتر"}) بیشتر است` };
  const needsConfirm = !ctx.automated && value > (s.confirm_above[quote] ?? Infinity) && !ctx.confirmed;
  return { ok: true, value, needsConfirm };
}

/** Today's profit or loss of automated trading in one quote currency: realised plus open, at the last price. */
export function automationPnl(fills: { symbol: string; side: string; qty: number; price: number }[], last: (s: string) => number) {
  const by = new Map<string, { cash: number; qty: number }>();
  for (const f of fills) { const x = by.get(f.symbol) ?? { cash: 0, qty: 0 }; x.cash += (f.side === "sell" ? 1 : -1) * f.qty * f.price; x.qty += (f.side === "buy" ? 1 : -1) * f.qty; by.set(f.symbol, x); }
  let pnl = 0; for (const [s, x] of by) pnl += x.cash + x.qty * last(s); return pnl;
}

/** Conditional trigger test: stop/take/trailing. Returns the new extreme for trailing and whether it fires. */
export function trigger(kind: "stop" | "take" | "trailing", side: "buy" | "sell", price: number, t: { trigger?: number | null; trailPct?: number | null; extreme?: number | null }) {
  if (kind === "trailing") {
    const pct = (t.trailPct ?? 0) / 100;
    if (side === "sell") { const ext = Math.max(t.extreme ?? price, price); return { fire: price <= ext * (1 - pct), extreme: ext }; }
    const ext = Math.min(t.extreme ?? price, price); return { fire: price >= ext * (1 + pct), extreme: ext };
  }
  const tp = t.trigger!;
  // a sell stop fires on the way down, a sell take-profit on the way up; mirrored for buys
  const fire = kind === "stop" ? (side === "sell" ? price <= tp : price >= tp) : (side === "sell" ? price >= tp : price <= tp);
  return { fire, extreme: t.extreme ?? null };
}
