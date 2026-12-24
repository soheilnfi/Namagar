// Trade service core (spec §13). Runs ONLY inside scripts/trade-service.mts: it alone holds TRADE_MASTER_KEY,
// decrypts exchange credentials and talks to exchanges. The web app reaches it through lib/trade/client.ts.
import { randomUUID } from "node:crypto";
import { tdb } from "./db";
import { feeInfo } from "./fees";
import { ADAPTERS } from "./adapters";
import { sealCred, openCred } from "./envelope";
import { checkOrder, trigger, automationPnl, DEFAULT_SETTINGS, type Settings } from "./risk";
import type { Conn, Fill, OrderReq } from "./types";
import { getQuote } from "../market/registry";

export class TradeError extends Error { constructor(msg: string, public code = 400) { super(msg); } }
const fail = (m: string, code = 400): never => { throw new TradeError(m, code); };

async function event(userId: number | null, kind: string, detail: object, opts: { conn?: number; origin?: string; ip?: string } = {}) {
  await tdb.query("INSERT INTO trade_events(user_id,connection_id,kind,detail,origin,ip) VALUES($1,$2,$3,$4,$5,$6)", [userId, opts.conn ?? null, kind, JSON.stringify(detail), opts.origin ?? "user", opts.ip ?? null]);
}
// Notifications land in the main app's alert feed (bell, push); link opens the trading page.
async function notify(userId: number, message: string) {
  await tdb.query("INSERT INTO alert_events(user_id,message,link) VALUES($1,$2,'/trade')", [userId, message.slice(0, 300)]).catch(() => 0);
}

export async function lastPrice(symbol: string) { return (await getQuote(symbol)).last; }
let priceFn = lastPrice;
export function setPriceSource(fn: typeof lastPrice) { priceFn = fn; } // tests

async function settings(userId: number): Promise<Settings> {
  const r = (await tdb.query("SELECT max_order,confirm_above,daily_loss,sell_only,automation_halted,locked_until,lock_reason FROM trade_settings WHERE user_id=$1", [userId])).rows[0];
  return r ? { ...r, locked_until: r.locked_until ? new Date(r.locked_until).toISOString() : null } : DEFAULT_SETTINGS;
}
async function ensureSettings(userId: number) { await tdb.query("INSERT INTO trade_settings(user_id) VALUES($1) ON CONFLICT DO NOTHING", [userId]); }
/** One user at a time, so that a count and the insert that depends on it cannot be passed by parallel requests. */
async function withUserLock<T>(userId: number, fn: (q: (sql: string, args: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }>) => Promise<T>): Promise<T> {
  const c = await tdb.connect();
  try {
    await c.query("BEGIN"); await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`trade:${userId}`]);
    const out = await fn((sql, args) => c.query(sql, args)); await c.query("COMMIT"); return out;
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}
/** Resting limit orders one user may hold; market orders (how a stop-loss fires) are not counted against it. */
export const MAX_OPEN_LIMIT_ORDERS = 200;
export async function globalHalt() { return !!(await tdb.query("SELECT value FROM trade_flags WHERE name='halt_all'")).rows[0]?.value; }

async function conn(userId: number, id: number): Promise<Conn & { adapter: string }> {
  const r = (await tdb.query("SELECT id,user_id,adapter,level,cred,status FROM trade_connections WHERE id=$1 AND user_id=$2", [id, userId])).rows[0];
  if (!r || r.status === "revoked") fail("اتصال پیدا نشد", 404);
  return { id: Number(r.id), userId, adapter: r.adapter, level: r.level, cred: r.cred?.length ? openCred(r.cred, `conn:${r.id}`) : {} };
}
const adapterOf = (id: string) => ADAPTERS[id] ?? fail("کارگزار ناشناخته");

// ---------- connections ----------
export async function overview(userId: number) {
  const conns = (await tdb.query("SELECT id,adapter,label,level,hint,status,last_error,last_sync_at,created_at FROM trade_connections WHERE user_id=$1 AND status<>'revoked' ORDER BY id", [userId])).rows;
  return {
    adapters: Object.values(ADAPTERS).map((a) => ({ id: a.id, name: a.name, kind: a.kind, ready: a.ready(), note: a.note, fees: feeInfo(a.id), credFields: a.credFields.map((f) => ({ key: f.key, label: f.label, secret: !!f.secret })), markets: a.markets() })),
    connections: conns, settings: await settings(userId), halted: await globalHalt(), schedules: await (await import("./extras")).schedules(userId),
  };
}
export async function connect(userId: number, a: { adapter: string; label: string; level: "read" | "trade"; cred: Record<string, string> }, ip?: string) {
  const ad = adapterOf(a.adapter); if (!ad.ready()) fail("این کارگزار هنوز فعال نیست");
  if ((await tdb.query("SELECT count(*)::int n FROM trade_connections WHERE user_id=$1 AND status<>'revoked'", [userId])).rows[0].n >= 10) fail("حداکثر ۱۰ اتصال");
  const cred: Record<string, string> = {}; for (const f of ad.credFields) cred[f.key] = String(a.cred?.[f.key] ?? "").trim().slice(0, 500);
  const v = await ad.validate(cred, a.level); if (!v.ok) fail(v.error);
  await ensureSettings(userId);
  const id = Number((await tdb.query("INSERT INTO trade_connections(user_id,adapter,label,level,cred,hint) VALUES($1,$2,$3,$4,'\\x',$5) RETURNING id", [userId, ad.id, a.label.slice(0, 60) || ad.name, a.level, v.ok ? v.hint : ""])).rows[0].id);
  await tdb.query("UPDATE trade_connections SET cred=$2 WHERE id=$1", [id, sealCred(cred, `conn:${id}`)]);
  await ad.onConnect?.(id);
  await event(userId, "connect", { adapter: ad.id, level: a.level }, { conn: id, ip });
  await notify(userId, `اتصال «${a.label || ad.name}» (${a.level === "trade" ? "معامله" : "فقط خواندن"}) اضافه شد. اگر شما نبودید، فوراً آن را حذف کنید.`);
  return { id };
}
export async function disconnect(userId: number, id: number, ip?: string) {
  const c = await conn(userId, id);
  await cancelAll(userId, "disconnect", c.id);
  // the credential is destroyed, the row stays for the order history and audit trail
  await tdb.query("UPDATE trade_connections SET status='revoked', cred='\\x' WHERE id=$1", [id]);
  await tdb.query("UPDATE trade_conditionals SET status='canceled' WHERE connection_id=$1 AND status='active'", [id]);
  await event(userId, "disconnect", {}, { conn: id, ip });
  return { ok: true };
}
export async function balances(userId: number, id: number) {
  const c = await conn(userId, id); const ad = adapterOf(c.adapter);
  try { const b = await ad.balances(c); await tdb.query("UPDATE trade_connections SET last_sync_at=now(), status='ok', last_error=NULL WHERE id=$1", [id]); return b; }
  catch (e) { await tdb.query("UPDATE trade_connections SET status='error', last_error=$2 WHERE id=$1", [id, (e as Error).message.slice(0, 200)]); throw new TradeError((e as Error).message); }
}

// ---------- orders ----------
export type PlaceIn = Omit<OrderReq, "clientId"> & { connectionId: number; clientId?: string; confirmed?: boolean; origin?: string };
export async function place(userId: number, o: PlaceIn, ip?: string): Promise<{ id: string; status: string; error?: string } | { needsConfirm: true; value: number }> {
  const origin = o.origin ?? "user"; const automated = origin !== "user" && !origin.startsWith("basket:"); // a basket is the person acting
  const c = await conn(userId, o.connectionId); const ad = adapterOf(c.adapter);
  if (!ad.ready()) fail("این کارگزار هنوز فعال نیست");
  if (c.level !== "trade") fail("این اتصال فقط خواندنی است");
  const m = ad.markets().find((x) => x.symbol === o.symbol) ?? fail("این نماد در این کارگزار معامله نمی‌شود");
  const s = await settings(userId); const last = await priceFn(o.symbol);
  const chk = checkOrder(o, last, m.quote, s, { automated, confirmed: !!o.confirmed, halted: await globalHalt() });
  if (!chk.ok) { await event(userId, "order-rejected", { symbol: o.symbol, side: o.side, qty: o.qty, reason: chk.error }, { conn: c.id, origin, ip }); await maybeLock(userId); fail(chk.error); }
  if (chk.ok && chk.needsConfirm) return { needsConfirm: true, value: chk.value };
  const clientId = (o.clientId ?? randomUUID()).slice(0, 64);
  const ins = await withUserLock(userId, async (q) => {
    if (o.type === "limit" && (await q("SELECT count(*)::int n FROM trade_orders WHERE user_id=$1 AND type='limit' AND status IN ('open','partial','pending') AND client_id<>$2", [userId, clientId])).rows[0].n >= MAX_OPEN_LIMIT_ORDERS) fail(`حداکثر ${MAX_OPEN_LIMIT_ORDERS} سفارش محدود باز`);
    return q(`INSERT INTO trade_orders(user_id,connection_id,client_id,symbol,side,type,qty,price,tif,expires_at,origin)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (user_id,client_id) DO NOTHING RETURNING id`,
      [userId, c.id, clientId, o.symbol, o.side, o.type, o.qty, o.type === "limit" ? o.price : null, o.tif, o.tif === "date" ? o.expiresAt : null, origin]);
  });
  if (!ins.rowCount) { // same clientId again: idempotent, report the original
    const ex = (await tdb.query("SELECT id,status FROM trade_orders WHERE user_id=$1 AND client_id=$2", [userId, clientId])).rows[0]; return { id: ex.id, status: ex.status };
  }
  const id = ins.rows[0].id as string;
  let f: Fill;
  try { f = await ad.place(c, { ...o, clientId, id }); }
  catch (e) { f = { status: "rejected", filledQty: 0, avgPrice: null, fee: 0, error: (e as Error).message.slice(0, 200) }; }
  await applyFill(id, f);
  await event(userId, f.status === "rejected" ? "order-rejected" : "order-placed", { id, symbol: o.symbol, side: o.side, type: o.type, qty: o.qty, price: o.price ?? null, value: chk.ok ? chk.value : null, status: f.status, error: f.error }, { conn: c.id, origin, ip });
  if (f.status === "rejected") await maybeLock(userId);
  if (f.status === "filled" && !origin.startsWith("copy:")) await mirrorFill(userId, { id, symbol: o.symbol, side: o.side, qty: f.filledQty });
  if (automated || f.status === "filled") await notify(userId, `${o.side === "buy" ? "خرید" : "فروش"} ${o.qty} ${o.symbol}: ${STATUS_FA[f.status]}${automated ? ` (خودکار: ${origin})` : ""}${f.error ? ` — ${f.error}` : ""}`);
  return { id, status: f.status, error: f.error };
}
export const STATUS_FA: Record<string, string> = { pending: "در حال ارسال", open: "باز", partial: "بخشی انجام شد", filled: "انجام شد", canceled: "لغو شد", rejected: "رد شد", error: "خطا" };
/** Copy trading hook; lazy import avoids a module cycle. Copies of copies are never made. */
async function mirrorFill(userId: number, o: { id: string; symbol: string; side: "buy" | "sell"; qty: number }) {
  await (await import("./copy")).mirror(userId, o).catch((e) => console.warn("mirror", (e as Error).message));
}
async function applyFill(id: string, f: Fill) {
  await tdb.query(`UPDATE trade_orders SET status=$2, filled_qty=$3, avg_price=$4, fee=$5, exchange_id=coalesce($6,exchange_id), error=$7, updated_at=now() WHERE id=$1`,
    [id, f.status, f.filledQty, f.avgPrice, f.fee, f.exchangeId ?? null, f.error ?? null]);
}
/** Too many rejected orders in a short time looks like a runaway script or a stolen session: lock for 30 minutes. */
async function maybeLock(userId: number) {
  const n = (await tdb.query("SELECT count(*)::int n FROM trade_events WHERE user_id=$1 AND kind='order-rejected' AND created_at > now()-interval '10 minutes'", [userId])).rows[0].n;
  if (n < 15) return;
  await ensureSettings(userId);
  const r = await tdb.query("UPDATE trade_settings SET locked_until=now()+interval '30 minutes', lock_reason='سفارش‌های ردشده‌ی پیاپی' WHERE user_id=$1 AND (locked_until IS NULL OR locked_until<now())", [userId]);
  if (r.rowCount) { await event(userId, "locked", { reason: "rejections", count: n }, { origin: "system" }); await notify(userId, "معامله به‌خاطر سفارش‌های ردشده‌ی پیاپی ۳۰ دقیقه قفل شد."); }
}
export async function cancel(userId: number, orderId: string, ip?: string, origin = "user") {
  const o = (await tdb.query("SELECT * FROM trade_orders WHERE id=$1 AND user_id=$2", [orderId, userId])).rows[0] ?? fail("سفارش پیدا نشد", 404);
  if (!["open", "partial", "pending"].includes(o.status)) return { status: o.status };
  const c = await conn(userId, Number(o.connection_id));
  if (o.exchange_id) await adapterOf(c.adapter).cancel(c, o.exchange_id);
  await tdb.query("UPDATE trade_orders SET status='canceled', updated_at=now() WHERE id=$1 AND status IN ('open','partial','pending')", [orderId]);
  await event(userId, "order-canceled", { id: orderId }, { conn: c.id, ip, origin });
  return { status: "canceled" };
}
export async function orders(userId: number, limit = 100) {
  return (await tdb.query(`SELECT o.id,o.connection_id,c.label,o.symbol,o.side,o.type,o.qty::float8,o.price::float8,o.tif,o.status,o.filled_qty::float8,o.avg_price::float8,o.fee::float8,o.origin,o.error,o.created_at
    FROM trade_orders o JOIN trade_connections c ON c.id=o.connection_id WHERE o.user_id=$1 ORDER BY o.created_at DESC LIMIT $2`, [userId, Math.min(limit, 500)])).rows;
}

// ---------- conditional orders (held by the platform, fired by the service loop) ----------
export async function addConditional(userId: number, a: { connectionId: number; symbol: string; kind: "stop" | "take" | "trailing"; side: "buy" | "sell"; qty: number; trigger?: number; trailPct?: number; limitPrice?: number; oco?: string; note?: string }, ip?: string) {
  const c = await conn(userId, a.connectionId); if (c.level !== "trade") fail("این اتصال فقط خواندنی است");
  const ad = adapterOf(c.adapter); if (!ad.markets().some((m) => m.symbol === a.symbol)) fail("نماد نامعتبر");
  if (!(a.qty > 0)) fail("مقدار نامعتبر");
  if (a.kind === "trailing" ? !(a.trailPct! > 0 && a.trailPct! <= 50) : !(a.trigger! > 0)) fail(a.kind === "trailing" ? "درصد دنباله‌دار بین ۰ تا ۵۰" : "قیمت فعال‌سازی لازم است");
  const r = await withUserLock(userId, async (q) => {
    if ((await q("SELECT count(*)::int n FROM trade_conditionals WHERE user_id=$1 AND status='active'", [userId])).rows[0].n >= 50) fail("حداکثر ۵۰ سفارش شرطی فعال");
    return q(`INSERT INTO trade_conditionals(user_id,connection_id,symbol,kind,side,qty,trigger_price,trail_pct,limit_price,oco_group,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [userId, c.id, a.symbol, a.kind, a.side, a.qty, a.kind === "trailing" ? null : a.trigger, a.kind === "trailing" ? a.trailPct : null, a.limitPrice ?? null, a.oco?.slice(0, 40) ?? null, a.note?.slice(0, 200) ?? null]);
  });
  await event(userId, "conditional-added", { id: r.rows[0].id, ...a }, { conn: c.id, ip });
  return { id: Number(r.rows[0].id) };
}
export async function cancelConditional(userId: number, id: number, ip?: string) {
  await tdb.query("UPDATE trade_conditionals SET status='canceled' WHERE id=$1 AND user_id=$2 AND status='active'", [id, userId]);
  await event(userId, "conditional-canceled", { id }, { ip }); return { ok: true };
}
export async function conditionals(userId: number) {
  return (await tdb.query("SELECT id,connection_id,symbol,kind,side,qty::float8,trigger_price::float8,trail_pct::float8,extreme::float8,limit_price::float8,oco_group,status,order_id,note,created_at,triggered_at FROM trade_conditionals WHERE user_id=$1 ORDER BY status='active' DESC, id DESC LIMIT 100", [userId])).rows;
}

// ---------- kill switch, settings, audit ----------
/** Cancel every open order and active conditional; stop all automation. */
export async function cancelAll(userId: number, why: string, connectionId?: number, ip?: string) {
  const open = (await tdb.query(`SELECT id FROM trade_orders WHERE user_id=$1 AND status IN ('open','partial','pending') ${connectionId ? "AND connection_id=$2" : ""}`, connectionId ? [userId, connectionId] : [userId])).rows;
  let failed = 0; for (const o of open) await cancel(userId, o.id, ip, why).catch(() => failed++);
  return { canceled: open.length - failed, failed };
}
export async function kill(userId: number, ip?: string) {
  await ensureSettings(userId);
  await tdb.query("UPDATE trade_settings SET automation_halted=true, updated_at=now() WHERE user_id=$1", [userId]);
  const conds = await tdb.query("UPDATE trade_conditionals SET status='canceled' WHERE user_id=$1 AND status='active'", [userId]);
  await tdb.query("UPDATE trade_schedules SET status='canceled', last_error='توقف اضطراری' WHERE user_id=$1 AND status='active'", [userId]);
  const r = await cancelAll(userId, "kill-switch", undefined, ip);
  await event(userId, "kill-switch", { ...r, conditionals: conds.rowCount }, { ip });
  await notify(userId, `کلید توقف اضطراری زده شد: ${r.canceled} سفارش و ${conds.rowCount} سفارش شرطی لغو شد و معاملات خودکار متوقف شد.`);
  return { ...r, conditionals: conds.rowCount };
}
/**
 * Account deletion: stop every automation, cancel at the exchanges and destroy the credentials. Safe to repeat.
 * Fails, so that the account is not deleted yet, while an order cannot be cancelled at its exchange.
 */
export async function erase(userId: number, ip?: string) {
  await ensureSettings(userId);
  await tdb.query("UPDATE trade_settings SET automation_halted=true, copy_leader=false, known_ips='{}', updated_at=now() WHERE user_id=$1", [userId]);
  await tdb.query("UPDATE trade_conditionals SET status='canceled' WHERE user_id=$1 AND status='active'", [userId]);
  await tdb.query("UPDATE trade_schedules SET status='canceled', last_error='حذف حساب' WHERE user_id=$1 AND status='active'", [userId]);
  await tdb.query("UPDATE trade_algos SET status='stopped' WHERE user_id=$1", [userId]);
  await tdb.query("UPDATE trade_copies SET status='stopped' WHERE follower_id=$1 OR leader_id=$1", [userId]);
  // orders of a connection that was already removed cannot be reached any more
  const open = (await tdb.query("SELECT o.id FROM trade_orders o JOIN trade_connections c ON c.id=o.connection_id WHERE o.user_id=$1 AND o.status IN ('open','partial','pending') AND c.status<>'revoked'", [userId])).rows;
  let failed = 0; for (const o of open) await cancel(userId, o.id, ip, "account-deleted").catch(() => failed++);
  if (failed) fail(`${failed} سفارش باز در کارگزار لغو نشد. آن‌ها را در خود کارگزار لغو کنید، اتصال را در صفحه‌ی معاملات حذف کنید و دوباره امتحان کنید.`, 409);
  await tdb.query("UPDATE trade_connections SET status='revoked', cred='\\x' WHERE user_id=$1", [userId]);
  await event(userId, "erased", { canceled: open.length }, { ip, origin: "system" });
  return { ok: true };
}
export async function saveSettings(userId: number, s: Partial<Pick<Settings, "max_order" | "confirm_above" | "daily_loss" | "sell_only" | "automation_halted">>, ip?: string) {
  await ensureSettings(userId);
  const clean = (o?: Record<string, number>) => o && Object.fromEntries(Object.entries(o).filter(([k, v]) => ["IRT", "USDT"].includes(k) && Number.isFinite(v) && v >= 0).map(([k, v]) => [k, Number(v)]));
  await tdb.query(`UPDATE trade_settings SET max_order=coalesce($2,max_order), confirm_above=coalesce($3,confirm_above), daily_loss=coalesce($4,daily_loss),
    sell_only=coalesce($5,sell_only), automation_halted=coalesce($6,automation_halted), updated_at=now() WHERE user_id=$1`,
    [userId, s.max_order ? JSON.stringify(clean(s.max_order)) : null, s.confirm_above ? JSON.stringify(clean(s.confirm_above)) : null, s.daily_loss ? JSON.stringify(clean(s.daily_loss)) : null, s.sell_only ?? null, s.automation_halted ?? null]);
  await event(userId, "settings", s, { ip }); return settings(userId);
}
export async function events(userId: number, limit = 100) {
  return (await tdb.query("SELECT id,connection_id,kind,detail,origin,ip,created_at FROM trade_events WHERE user_id=$1 ORDER BY id DESC LIMIT $2", [userId, Math.min(limit, 500)])).rows;
}
/** Called when a trading session is unlocked: remembers the IP and warns about new ones. */
export async function sessionOpened(userId: number, ip: string) {
  await ensureSettings(userId);
  const r = (await tdb.query("SELECT known_ips FROM trade_settings WHERE user_id=$1", [userId])).rows[0];
  const known: string[] = r?.known_ips ?? []; const fresh = !known.includes(ip);
  if (fresh) {
    await tdb.query("UPDATE trade_settings SET known_ips=(array_append(known_ips,$2))[greatest(1,array_length(known_ips,1)-18):] WHERE user_id=$1", [userId, ip]);
    if (known.length) await notify(userId, `جلسه‌ی معامله از نشانی تازه (${ip}) باز شد. اگر شما نبودید، رمز را عوض کنید و کلید توقف را بزنید.`);
  }
  await event(userId, "session-unlocked", { newIp: fresh }, { ip });
  return { newIp: fresh };
}
export async function setGlobalHalt(adminId: number, value: boolean) {
  await tdb.query("INSERT INTO trade_flags(name,value,changed_by) VALUES('halt_all',$1,$2) ON CONFLICT (name) DO UPDATE SET value=$1, changed_by=$2, changed_at=now()", [value, adminId]);
  await event(adminId, value ? "global-halt" : "global-resume", {}, { origin: "admin" }); return { halted: value };
}

// ---------- background loops ----------
/** Every row of a work list shared by all users, page by page: a fixed LIMIT would let parked rows starve the others. */
async function* everyRow(sql: string, start: string | number) {
  for (let after = start; ; ) {
    const rows = (await tdb.query(sql, [after])).rows; if (!rows.length) return;
    yield* rows; after = rows[rows.length - 1].id;
  }
}
export async function syncOrders() {
  const open = everyRow("SELECT id,user_id,connection_id,exchange_id,tif,expires_at,created_at,symbol,side,origin,qty::float8 FROM trade_orders WHERE status IN ('open','partial') AND exchange_id IS NOT NULL AND id > $1 ORDER BY id LIMIT 500", "00000000-0000-0000-0000-000000000000");
  let seen = 0;
  const tehranDay = (d: Date) => new Date(d.getTime() + 3.5 * 3600_000).toISOString().slice(0, 10);
  for await (const o of open) {
    seen++;
    try {
      const c = await conn(Number(o.user_id), Number(o.connection_id)); const ad = adapterOf(c.adapter);
      const expired = (o.tif === "day" && tehranDay(new Date(o.created_at)) !== tehranDay(new Date())) || (o.tif === "date" && o.expires_at && new Date(o.expires_at) < new Date());
      if (expired) { await cancel(Number(o.user_id), o.id, undefined, "expiry"); continue; }
      const f = await ad.status(c, o.exchange_id);
      if (f.status !== "open") { await applyFill(o.id, f); if (f.status === "filled" && !String(o.origin).startsWith("copy:")) await mirrorFill(Number(o.user_id), { id: o.id, symbol: o.symbol, side: o.side, qty: f.filledQty }); if (f.status === "filled") await notify(Number(o.user_id), `سفارش ${o.side === "buy" ? "خرید" : "فروش"} ${o.qty} ${o.symbol} انجام شد${f.avgPrice ? ` (${f.avgPrice})` : ""}`); }
    } catch (e) { console.warn("sync", o.id, (e as Error).message); }
  }
  return seen;
}
export async function runConditionals() {
  const act = everyRow("SELECT * FROM trade_conditionals WHERE status='active' AND id > $1 ORDER BY id LIMIT 500", 0);
  const prices = new Map<string, number>(); let fired = 0;
  for await (const t of act) {
    try {
      if (!prices.has(t.symbol)) prices.set(t.symbol, await priceFn(t.symbol));
      const px = prices.get(t.symbol)!;
      const r = trigger(t.kind, t.side, px, { trigger: t.trigger_price == null ? null : Number(t.trigger_price), trailPct: t.trail_pct == null ? null : Number(t.trail_pct), extreme: t.extreme == null ? null : Number(t.extreme) });
      if (!r.fire) { if (t.kind === "trailing" && r.extreme !== (t.extreme == null ? null : Number(t.extreme))) await tdb.query("UPDATE trade_conditionals SET extreme=$2 WHERE id=$1", [t.id, r.extreme]); continue; }
      // claim it first so two loops can never fire the same conditional twice
      const claim = await tdb.query("UPDATE trade_conditionals SET status='triggered', triggered_at=now() WHERE id=$1 AND status='active'", [t.id]); if (!claim.rowCount) continue;
      if (t.oco_group) await tdb.query("UPDATE trade_conditionals SET status='canceled' WHERE user_id=$1 AND oco_group=$2 AND id<>$3 AND status='active'", [t.user_id, t.oco_group, t.id]);
      const res = await place(Number(t.user_id), { connectionId: Number(t.connection_id), symbol: t.symbol, side: t.side, type: t.limit_price ? "limit" : "market", qty: Number(t.qty), price: t.limit_price ? Number(t.limit_price) : undefined, tif: "gtc", clientId: `cond-${t.id}`, origin: `conditional:${t.id}` })
        .catch(async (e) => { await tdb.query("UPDATE trade_conditionals SET status='failed', note=$2 WHERE id=$1", [t.id, (e as Error).message.slice(0, 200)]); await notify(Number(t.user_id), `سفارش شرطی ${t.symbol} فعال شد ولی ارسال نشد: ${(e as Error).message}`); return null; });
      if (res && "id" in res) await tdb.query("UPDATE trade_conditionals SET order_id=$2 WHERE id=$1", [t.id, res.id]);
      fired++;
    } catch (e) { console.warn("conditional", t.id, (e as Error).message); }
  }
  return fired;
}
/** Daily loss limit for automated orders (conditional, alert, algo, copy): past it, automation stops for the user. */
export async function checkDailyLoss() {
  const rows = (await tdb.query(`SELECT o.user_id, o.symbol, o.side, o.filled_qty::float8 qty, o.avg_price::float8 price, c.adapter
    FROM trade_orders o JOIN trade_connections c ON c.id=o.connection_id JOIN trade_settings s ON s.user_id=o.user_id
    WHERE o.origin<>'user' AND o.filled_qty>0 AND o.created_at > date_trunc('day', now() AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'Asia/Tehran' AND NOT s.automation_halted`)).rows;
  const byUser = new Map<number, typeof rows>(); for (const r of rows) byUser.set(Number(r.user_id), [...(byUser.get(Number(r.user_id)) ?? []), r]);
  let halted = 0;
  for (const [uid, fills] of byUser) {
    const s = await settings(uid); const px = new Map<string, number>();
    for (const f of fills) if (!px.has(f.symbol)) px.set(f.symbol, await priceFn(f.symbol).catch(() => f.price));
    for (const quote of ["USDT", "IRT"]) {
      const mine = fills.filter((f) => ADAPTERS[f.adapter]?.markets().find((m) => m.symbol === f.symbol)?.quote === quote);
      if (!mine.length) continue;
      const pnl = automationPnl(mine, (sym) => px.get(sym)!); const limit = s.daily_loss[quote];
      if (limit != null && pnl < -limit) {
        await tdb.query("UPDATE trade_settings SET automation_halted=true WHERE user_id=$1", [uid]);
        await event(uid, "daily-loss-halt", { quote, pnl, limit }, { origin: "system" });
        await notify(uid, `زیان امروز معاملات خودکار (${Math.round(pnl).toLocaleString("fa-IR")} ${quote === "IRT" ? "تومان" : "تتر"}) از سقف گذشت؛ معاملات خودکار متوقف شد.`);
        halted++; break;
      }
    }
  }
  return halted;
}
