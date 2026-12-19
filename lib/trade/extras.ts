// Basket orders (several orders at once) and TWAP schedules. Both go through `place`, so every order meets the
// same limits, sell-only mode, daily loss limit, kill switch and large-order confirmation as a manual one.
import { randomUUID } from "node:crypto";
import { tdb } from "./db";
import { place, TradeError, type PlaceIn } from "./service";
import { ADAPTERS } from "./adapters";
import { slicesOf } from "./fees";

const fail = (m: string): never => { throw new TradeError(m); };
type Leg = { symbol: string; side: "buy" | "sell"; qty: number; type?: "market" | "limit"; price?: number };

export async function basket(userId: number, a: { connectionId: number; legs: Leg[]; confirmed?: boolean }, ip?: string) {
  const legs = Array.isArray(a.legs) ? a.legs.slice(0, 11) : []; if (legs.length < 2 || legs.length > 10) fail("سبد باید ۲ تا ۱۰ سفارش داشته باشد");
  for (const l of legs) if (!(Number(l.qty) > 0) || !["buy", "sell"].includes(l.side) || typeof l.symbol !== "string" || (l.type === "limit" && !(Number(l.price) > 0))) fail("یکی از ردیف‌های سبد نامعتبر است");
  const tag = randomUUID().slice(0, 8); const out: { symbol: string; side: string; status: string; error?: string }[] = [];
  for (const l of legs) {
    try {
      const r = await place(userId, { connectionId: Number(a.connectionId), symbol: l.symbol, side: l.side, type: l.type === "limit" ? "limit" : "market", qty: Number(l.qty), price: l.type === "limit" ? Number(l.price) : undefined, tif: "gtc", clientId: `bk-${tag}-${out.length}`, origin: `basket:${tag}`, confirmed: !!a.confirmed } satisfies PlaceIn, ip);
      if ("needsConfirm" in r) { out.push({ symbol: l.symbol, side: l.side, status: "needs-confirm", error: "از آستانه‌ی تأیید بیشتر است؛ این ردیف را جدا و با کد ثبت کنید" }); continue; }
      out.push({ symbol: l.symbol, side: l.side, status: r.status, error: r.error });
    } catch (e) { out.push({ symbol: l.symbol, side: l.side, status: "rejected", error: (e as Error).message }); }
  }
  return { tag, results: out };
}

export async function schedule(userId: number, a: { act: string; id?: number; connectionId?: number; symbol?: string; side?: "buy" | "sell"; qty?: number; slices?: number; minutes?: number }) {
  if (a.act === "cancel") { await tdb.query("UPDATE trade_schedules SET status='canceled' WHERE id=$1 AND user_id=$2 AND status='active'", [Number(a.id), userId]); return { ok: true }; }
  if (a.act !== "create") fail("عملیات نامعتبر");
  const c = (await tdb.query("SELECT id,adapter,level FROM trade_connections WHERE id=$1 AND user_id=$2 AND status<>'revoked'", [Number(a.connectionId), userId])).rows[0] ?? fail("اتصال پیدا نشد");
  if (c.level !== "trade") fail("این اتصال فقط خواندنی است");
  const m = ADAPTERS[c.adapter]?.markets().find((x) => x.symbol === a.symbol) ?? fail("این نماد در این کارگزار معامله نمی‌شود");
  const slices = Math.round(Number(a.slices)), minutes = Number(a.minutes), qty = Number(a.qty);
  if (!(slices >= 2 && slices <= 100)) fail("تعداد بخش‌ها ۲ تا ۱۰۰"); if (!(minutes >= 1 && minutes <= 7 * 24 * 60)) fail("مدت ۱ دقیقه تا ۷ روز");
  if (!(qty > 0) || !["buy", "sell"].includes(String(a.side))) fail("مقدار یا سمت نامعتبر");
  if (m.market === "tse" && (!Number.isInteger(qty) || qty < slices)) fail("در بورس مقدار باید عدد صحیح و دست‌کم برابر تعداد بخش‌ها باشد");
  const every = Math.max(30, Math.round((minutes * 60) / (slices - 1)));
  if ((await tdb.query("SELECT count(*)::int n FROM trade_schedules WHERE user_id=$1 AND status='active'", [userId])).rows[0].n >= 5) fail("حداکثر ۵ سفارش زمان‌بندی‌شده‌ی فعال");
  const id = (await tdb.query("INSERT INTO trade_schedules(user_id,connection_id,symbol,side,total_qty,slices,every_sec) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id", [userId, c.id, a.symbol, a.side, qty, slices, every])).rows[0].id;
  return { id: Number(id), every };
}
export async function schedules(userId: number) {
  return (await tdb.query("SELECT id::int,connection_id::int,symbol,side,total_qty::float8,slices,every_sec,done_slices,sent_qty::float8,next_at,status,last_error,created_at FROM trade_schedules WHERE user_id=$1 ORDER BY id DESC LIMIT 20", [userId])).rows;
}
/** Send due slices (trade-service loop). */
export async function runSchedules() {
  const due = (await tdb.query("SELECT s.*, c.adapter FROM trade_schedules s JOIN trade_connections c ON c.id=s.connection_id WHERE s.status='active' AND s.next_at<=now() ORDER BY s.next_at LIMIT 50")).rows;
  for (const s of due) {
    const m = ADAPTERS[s.adapter]?.markets().find((x) => x.symbol === s.symbol);
    const qty = slicesOf(Number(s.total_qty), s.slices, m?.market === "tse")[s.done_slices];
    let err: string | null = null;
    try {
      const r = await place(Number(s.user_id), { connectionId: Number(s.connection_id), symbol: s.symbol, side: s.side, type: "market", qty, tif: "gtc", clientId: `tw-${s.id}-${s.done_slices}`, origin: `twap:${s.id}`, confirmed: false } satisfies PlaceIn);
      if ("needsConfirm" in r) err = "هر بخش از آستانه‌ی تأیید سفارش بزرگ بیشتر است؛ تعداد بخش‌ها را بیشتر کنید"; else if (r.status === "rejected") err = r.error ?? "رد شد";
    } catch (e) { err = (e as Error).message; }
    if (err) await tdb.query("UPDATE trade_schedules SET status='error', last_error=$2 WHERE id=$1", [s.id, err.slice(0, 200)]);
    else await tdb.query(`UPDATE trade_schedules SET done_slices=done_slices+1, sent_qty=sent_qty+$2, next_at=now()+make_interval(secs => every_sec),
      status=CASE WHEN done_slices+1>=slices THEN 'done' ELSE 'active' END WHERE id=$1`, [s.id, qty]);
  }
  return due.length;
}
