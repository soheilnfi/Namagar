// Sandbox exchange: real prices, fake money. Lets every part of the trading flow (risk checks, two-step
// confirmation, conditional orders, kill switch, automation) be exercised without a contract or real funds.
import type { Adapter, Conn, Fill, Market, OrderReq } from "../types";
import { tdb } from "../db";
import { getQuote } from "../../market/registry";

const FEE = 0.001;
const MARKETS: Market[] = [
  ...["BTC", "ETH", "SOL", "BNB", "XRP", "TON"].map((b) => ({ symbol: `${b}USDT`, base: b, quote: "USDT" as const, market: "crypto" as const })),
  { symbol: "BTCIRT", base: "BTC", quote: "IRT", market: "crypto" },
  { symbol: "USDTIRT", base: "USDT", quote: "IRT", market: "crypto" },
];
const mk = (s: string) => { const m = MARKETS.find((x) => x.symbol === s); if (!m) throw new Error("این بازار در حساب آزمایشی نیست"); return m; };
export const sandboxLast = async (symbol: string) => (await getQuote(symbol)).last;

type Q = { query: typeof tdb.query };
async function move(connId: number, asset: string, dFree: number, dLocked: number) {
  return moveOn(tdb, connId, asset, dFree, dLocked);
}
async function moveOn(q: Q, connId: number, asset: string, dFree: number, dLocked: number) {
  const r = await q.query(`INSERT INTO trade_sandbox_balances(connection_id,asset,free,locked) VALUES($1,$2,$3,$4)
    ON CONFLICT (connection_id,asset) DO UPDATE SET free=trade_sandbox_balances.free+$3, locked=trade_sandbox_balances.locked+$4
    RETURNING free::float8, locked::float8`, [connId, asset, dFree, dLocked]);
  if (r.rows[0].free < -1e-9 || r.rows[0].locked < -1e-9) throw new Error("موجودی کافی نیست");
}
/** One transaction on one pooled connection, serialised per sandbox account with an advisory lock. */
async function tx<T>(connId: number, fn: (mv: (asset: string, dFree: number, dLocked: number) => Promise<void>, q: Q) => Promise<T>) {
  const c = await tdb.connect();
  try {
    await c.query("BEGIN"); await c.query("SELECT pg_advisory_xact_lock($1)", [connId]);
    const v = await fn((a, f, l) => moveOn(c as unknown as Q, connId, a, f, l), c as unknown as Q); await c.query("COMMIT"); return v;
  } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); }
}

export const sandbox: Adapter = {
  id: "sandbox", name: "حساب آزمایشی نماگر", kind: "crypto", note: "قیمت واقعی، پول مجازی: ۱٬۰۰۰ تتر و ۱۰۰ میلیون تومان موجودی اولیه. برای تمرین و آزمودن قوانین ریسک.",
  ready: () => true, credFields: [], markets: () => MARKETS,
  async validate() { return { ok: true, hint: "sandbox" }; },
  async onConnect(connId) { await move(connId, "USDT", 1000, 0); await move(connId, "IRT", 100_000_000, 0); },
  async balances(c: Conn) {
    return (await tdb.query("SELECT asset, free::float8, locked::float8 FROM trade_sandbox_balances WHERE connection_id=$1 AND (free>0 OR locked>0) ORDER BY asset", [c.id])).rows;
  },
  async place(c: Conn, o: OrderReq & { id: string }): Promise<Fill> {
    const m = mk(o.symbol); const last = await sandboxLast(o.symbol);
    return tx(c.id, async (mv) => {
      if (o.type === "market") {
        const px = last; const cost = o.qty * px;
        if (o.side === "buy") { await mv(m.quote, -cost * (1 + FEE), 0); await mv(m.base, o.qty, 0); }
        else { await mv(m.base, -o.qty, 0); await mv(m.quote, cost * (1 - FEE), 0); }
        return { status: "filled", filledQty: o.qty, avgPrice: px, fee: cost * FEE, exchangeId: `sb-${o.id}` };
      }
      // limit: reserve funds; the service's sync loop fills it when the price crosses
      if (o.side === "buy") await mv(m.quote, -o.qty * o.price! * (1 + FEE), o.qty * o.price! * (1 + FEE));
      else await mv(m.base, -o.qty, o.qty);
      return { status: "open", filledQty: 0, avgPrice: null, fee: 0, exchangeId: `sb-${o.id}` };
    });
  },
  async cancel(c: Conn, exchangeId: string) {
    const o = (await tdb.query("SELECT * FROM trade_orders WHERE exchange_id=$1 AND connection_id=$2", [exchangeId, c.id])).rows[0];
    if (!o || !["open", "partial"].includes(o.status)) return;
    const m = mk(o.symbol); const q = Number(o.qty) - Number(o.filled_qty);
    await tx(c.id, async (mv, db) => {
      // re-read under the lock: a fill or another cancel may have won the race
      const st = (await db.query("SELECT status FROM trade_orders WHERE id=$1 FOR UPDATE", [o.id])).rows[0]?.status;
      if (!["open", "partial"].includes(st)) return;
      if (o.side === "buy") { const v = q * Number(o.price) * (1 + FEE); await mv(m.quote, v, -v); } else await mv(m.base, q, -q);
      await db.query("UPDATE trade_orders SET status='canceled', updated_at=now() WHERE id=$1", [o.id]);
    });
  },
  async status(c: Conn, exchangeId: string): Promise<Fill> {
    const o = (await tdb.query("SELECT * FROM trade_orders WHERE exchange_id=$1 AND connection_id=$2", [exchangeId, c.id])).rows[0];
    if (!o) return { status: "rejected", filledQty: 0, avgPrice: null, fee: 0, error: "سفارش پیدا نشد" };
    if (o.type !== "limit" || !["open", "partial"].includes(o.status)) return { status: o.status, filledQty: Number(o.filled_qty), avgPrice: o.avg_price == null ? null : Number(o.avg_price), fee: Number(o.fee) };
    const m = mk(o.symbol); const last = await sandboxLast(o.symbol); const px = Number(o.price); const qty = Number(o.qty);
    const cross = o.side === "buy" ? last <= px : last >= px;
    if (!cross) return { status: "open", filledQty: 0, avgPrice: null, fee: 0 };
    const v = qty * px;
    const done = await tx(c.id, async (mv, db) => {
      const st = (await db.query("SELECT status FROM trade_orders WHERE id=$1 FOR UPDATE", [o.id])).rows[0]?.status;
      if (!["open", "partial"].includes(st)) return false;
      if (o.side === "buy") { await mv(m.quote, 0, -v * (1 + FEE)); await mv(m.base, qty, 0); }
      else { await mv(m.base, 0, -qty); await mv(m.quote, v * (1 - FEE), 0); }
      await db.query("UPDATE trade_orders SET status='filled', filled_qty=$2, avg_price=$3, fee=$4, updated_at=now() WHERE id=$1", [o.id, qty, px, v * FEE]);
      return true;
    });
    if (!done) { const n = (await tdb.query("SELECT status, filled_qty::float8 f, avg_price::float8 a, fee::float8 fee FROM trade_orders WHERE id=$1", [o.id])).rows[0]; return { status: n.status, filledQty: n.f, avgPrice: n.a, fee: n.fee }; }
    return { status: "filled", filledQty: qty, avgPrice: px, fee: v * FEE };
  },
};
