// Paper trading on live prices. Cash and positions change only inside transactions with the account row
// locked, so two orders cannot spend the same money.
import type { PoolClient } from "pg";
import { db } from "./db";
import { findInstrument, tseCode, ruleMarket } from "../market/instruments";
import { getQuote } from "../market/registry";
import { watch, marketOpen, queueOf } from "../tse/server";
import { RULES } from "../backtest/engine";
import { validate, limitFill, currencyOf, type Quote, type OrderIn } from "../paper/rules";

const marketOf = ruleMarket;
const qc = new Map<string, { at: number; q: Quote }>();
export async function paperQuote(symbol: string): Promise<Quote> {
  const h = qc.get(symbol); if (h && Date.now() - h.at < 10_000) return h.q;
  const m = marketOf(symbol); if (!m) throw new Error("نماد ناشناخته");
  let q: Quote;
  const code = m === "tse" ? tseCode(symbol) : null;
  const row = code ? (await watch()).rows.find((r) => r.insCode === code) : null;
  if (row && row.last > 0) q = { price: row.last, market: m, open: marketOpen(), queue: queueOf(row), min: row.minAllowed, max: row.maxAllowed };
  else q = { price: (await getQuote(symbol)).last, market: m, open: m === "tse" ? marketOpen() : true, queue: null };
  qc.set(symbol, { at: Date.now(), q }); return q;
}

async function lockAccount(c: PoolClient, accountId: number, userId?: number) {
  const r = await c.query(`SELECT * FROM paper_accounts WHERE id=$1 ${userId ? "AND user_id=$2" : ""} FOR UPDATE`, userId ? [accountId, userId] : [accountId]);
  return r.rows[0] ?? null;
}
async function available(c: PoolClient, accountId: number, symbol: string) {
  const r = await c.query(`SELECT coalesce((SELECT qty FROM paper_positions WHERE account_id=$1 AND symbol=$2),0)
    - coalesce((SELECT sum(qty) FROM paper_orders WHERE account_id=$1 AND symbol=$2 AND side='sell' AND status='open'),0) AS a`, [accountId, symbol]);
  return Number(r.rows[0].a);
}
async function applyFill(c: PoolClient, accountId: number, symbol: string, side: "buy" | "sell", qty: number, price: number) {
  if (side === "buy") await c.query(`INSERT INTO paper_positions(account_id,symbol,qty,avg_price) VALUES($1,$2,$3,$4)
    ON CONFLICT (account_id,symbol) DO UPDATE SET avg_price=(paper_positions.qty*paper_positions.avg_price + EXCLUDED.qty*EXCLUDED.avg_price)/(paper_positions.qty+EXCLUDED.qty), qty=paper_positions.qty+EXCLUDED.qty`, [accountId, symbol, qty, price]);
  else { await c.query("UPDATE paper_positions SET qty=qty-$3 WHERE account_id=$1 AND symbol=$2", [accountId, symbol, qty]); await c.query("DELETE FROM paper_positions WHERE account_id=$1 AND symbol=$2 AND qty <= 1e-12", [accountId, symbol]); }
}

export type PlaceResult = { ok: true; id: number; status: "filled" | "open"; price?: number } | { ok: false; reason: string };
export async function placeOrder(accountId: number, symbol: string, o: OrderIn, opts: { userId?: number; source?: string } = {}): Promise<PlaceResult> {
  const inst = findInstrument(symbol); if (!inst) return { ok: false, reason: "نماد ناشناخته" };
  const q = await paperQuote(inst.symbol);
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const acc = await lockAccount(c, accountId, opts.userId); if (!acc) { await c.query("ROLLBACK"); return { ok: false, reason: "حساب پیدا نشد" }; }
    if (currencyOf(inst.quote) !== acc.currency) { await c.query("ROLLBACK"); return { ok: false, reason: acc.currency === "IRT" ? "این حساب تومانی است؛ این نماد دلاری/تتری است" : "این حساب تتری است؛ این نماد تومانی است" }; }
    const chk = validate(o, q, Number(acc.cash), await available(c, accountId, inst.symbol));
    if (!chk.ok) { await c.query("ROLLBACK"); return chk; }
    let id: number;
    if (o.type === "market") {
      await c.query("UPDATE paper_accounts SET cash = cash + $2 WHERE id=$1", [accountId, o.side === "buy" ? -chk.total : chk.total]);
      await applyFill(c, accountId, inst.symbol, o.side, o.qty, chk.price);
      id = (await c.query("INSERT INTO paper_orders(account_id,symbol,side,type,qty,status,fill_price,fee,source,filled_at) VALUES($1,$2,$3,'market',$4,'filled',$5,$6,$7,now()) RETURNING id",
        [accountId, inst.symbol, o.side, o.qty, chk.price, chk.fee, opts.source ?? "manual"])).rows[0].id;
    } else {
      const reserve = o.side === "buy" ? chk.total : 0;
      if (reserve) await c.query("UPDATE paper_accounts SET cash = cash - $2 WHERE id=$1", [accountId, reserve]);
      id = (await c.query("INSERT INTO paper_orders(account_id,symbol,side,type,qty,limit_price,reserved,status,source) VALUES($1,$2,$3,'limit',$4,$5,$6,'open',$7) RETURNING id",
        [accountId, inst.symbol, o.side, o.qty, o.limit, reserve, opts.source ?? "manual"])).rows[0].id;
    }
    await c.query("COMMIT");
    return { ok: true, id: Number(id), status: o.type === "market" ? "filled" : "open", price: o.type === "market" ? chk.price : undefined };
  } catch (e) { await c.query("ROLLBACK").catch(() => 0); throw e; } finally { c.release(); }
}

export async function cancelOrder(accountId: number, orderId: number, userId: number) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    if (!(await lockAccount(c, accountId, userId))) { await c.query("ROLLBACK"); return false; }
    const r = await c.query("UPDATE paper_orders SET status='canceled' WHERE id=$1 AND account_id=$2 AND status='open' RETURNING reserved", [orderId, accountId]);
    if (r.rows[0]) await c.query("UPDATE paper_accounts SET cash=cash+$2 WHERE id=$1", [accountId, r.rows[0].reserved]);
    await c.query("COMMIT"); return !!r.rows[0];
  } catch (e) { await c.query("ROLLBACK").catch(() => 0); throw e; } finally { c.release(); }
}

/** Fill resting limit orders whose price was reached (called by scripts/paper every few seconds). */
export async function matchOpenOrders() {
  const open = (await db.query("SELECT id,account_id,symbol,side,qty::float8 AS qty,limit_price::float8 AS limit_price,reserved::float8 AS reserved FROM paper_orders WHERE status='open' ORDER BY id")).rows;
  let filled = 0;
  for (const o of open) {
    const q = await paperQuote(o.symbol).catch(() => null); if (!q) continue;
    const px = limitFill(o.side, o.limit_price, q); if (px == null) continue;
    const r = RULES[q.market]; const c = await db.connect();
    try {
      await c.query("BEGIN");
      await lockAccount(c, o.account_id);
      const still = await c.query("SELECT 1 FROM paper_orders WHERE id=$1 AND status='open' FOR UPDATE", [o.id]); if (!still.rows[0]) { await c.query("ROLLBACK"); continue; }
      if (o.side === "buy") {
        const fee = o.qty * px * r.buyFee; const cost = o.qty * px + fee;
        await c.query("UPDATE paper_accounts SET cash=cash+$2 WHERE id=$1", [o.account_id, o.reserved - cost]); // refund what the better price saved
        await applyFill(c, o.account_id, o.symbol, "buy", o.qty, px);
        await c.query("UPDATE paper_orders SET status='filled', fill_price=$2, fee=$3, reserved=0, filled_at=now() WHERE id=$1", [o.id, px, fee]);
      } else {
        const pos = await c.query("SELECT qty::float8 AS q FROM paper_positions WHERE account_id=$1 AND symbol=$2", [o.account_id, o.symbol]);
        if ((pos.rows[0]?.q ?? 0) + 1e-9 < o.qty) { await c.query("UPDATE paper_orders SET status='rejected', note='دارایی کافی نبود' WHERE id=$1", [o.id]); await c.query("COMMIT"); continue; }
        const fee = o.qty * px * r.sellFee;
        await c.query("UPDATE paper_accounts SET cash=cash+$2 WHERE id=$1", [o.account_id, o.qty * px - fee]);
        await applyFill(c, o.account_id, o.symbol, "sell", o.qty, px);
        await c.query("UPDATE paper_orders SET status='filled', fill_price=$2, fee=$3, filled_at=now() WHERE id=$1", [o.id, px, fee]);
      }
      await c.query("COMMIT"); filled++;
    } catch (e) { await c.query("ROLLBACK").catch(() => 0); console.error("paper fill", (e as Error).message); } finally { c.release(); }
  }
  return filled;
}

/** Account value at current prices: free cash + cash held by open buy orders + positions. */
export async function valuation(accountId: number) {
  const acc = (await db.query("SELECT cash::float8 AS cash, initial::float8 AS initial, (SELECT coalesce(sum(reserved),0)::float8 FROM paper_orders WHERE account_id=$1 AND status='open') AS reserved FROM paper_accounts WHERE id=$1", [accountId])).rows[0];
  if (!acc) return null;
  const pos = (await db.query("SELECT symbol, qty::float8 AS qty, avg_price::float8 AS avg FROM paper_positions WHERE account_id=$1 ORDER BY symbol", [accountId])).rows;
  const positions = await Promise.all(pos.map(async (p) => { const q = await paperQuote(p.symbol).catch(() => null); const price = q?.price ?? p.avg; return { symbol: p.symbol as string, qty: p.qty as number, avg: p.avg as number, price, value: p.qty * price, pnl: (price - p.avg) * p.qty, pnlPct: p.avg ? (price / p.avg - 1) * 100 : 0, stale: !q }; }));
  const equity = acc.cash + acc.reserved + positions.reduce((a, p) => a + p.value, 0);
  return { cash: acc.cash as number, reserved: acc.reserved as number, initial: acc.initial as number, equity, returnPct: (equity / acc.initial - 1) * 100, positions };
}
