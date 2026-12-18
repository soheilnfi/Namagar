import { randomUUID } from "node:crypto";
import { db } from "../server/db";
import { seal, open } from "../server/crypto";
import type { Tx } from "./calc";

// Every query is scoped by user_id: ownership is checked on the server for each request.
export async function listPortfolios(userId: number) {
  const r = await db.query("SELECT id,name_enc FROM portfolios WHERE user_id=$1 ORDER BY created_at", [userId]);
  return r.rows.map((x) => ({ id: x.id as string, name: open<{ name: string }>(x.name_enc, `p:${x.id}`).name }));
}
export async function createPortfolio(userId: number, name: string, max: number) {
  const id = randomUUID();
  const r = await db.query(`INSERT INTO portfolios(id,user_id,name_enc) SELECT $1,$2,$3 WHERE (SELECT count(*) FROM portfolios WHERE user_id=$2) < $4 RETURNING id`,
    [id, userId, seal({ name }, `p:${id}`), max]);
  return r.rows[0]?.id as string | undefined;
}
export async function owned(userId: number, pid: string) {
  if (!/^[0-9a-f-]{36}$/.test(pid)) return false;
  return !!(await db.query("SELECT 1 FROM portfolios WHERE id=$1 AND user_id=$2", [pid, userId])).rows[0];
}
export async function getTxs(pid: string): Promise<Tx[]> {
  const r = await db.query("SELECT id,payload FROM portfolio_tx WHERE portfolio_id=$1", [pid]);
  return r.rows.map((x) => ({ ...open<Omit<Tx, "id">>(x.payload, `t:${pid}:${x.id}`), id: x.id }));
}
export async function addTx(pid: string, tx: Omit<Tx, "id">) {
  const id = randomUUID();
  await db.query("INSERT INTO portfolio_tx(id,portfolio_id,payload) VALUES($1,$2,$3)", [id, pid, seal(tx, `t:${pid}:${id}`)]);
  return id;
}
export async function deleteTx(pid: string, txId: string) {
  if (!/^[0-9a-f-]{36}$/.test(txId)) return;
  await db.query("DELETE FROM portfolio_tx WHERE id=$1 AND portfolio_id=$2", [txId, pid]);
}
