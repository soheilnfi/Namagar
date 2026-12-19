// Script marketplace (spec §7): a listing is a frozen, encrypted copy of an author's script.
// "open" listings show their code and can be copied; "protected" ones are run-only: their code is
// only ever decrypted on the server (preview, backtest worker, paper bots) and never sent to a browser.
import { db } from "./db";
import { seal, open } from "./crypto";

export type ListingRow = { id: number; name: string; description: string; mode: "open" | "protected"; price_toman: number; is_strategy: boolean; version: number; installs: number; likes: number;
  created_at: string; updated_at: string; author: { id: number; handle: string | null; name: string; verified: boolean } };
const COLS = `l.id,l.name,l.description,l.mode,l.price_toman,l.is_strategy,l.version,l.installs,l.likes,l.created_at,l.updated_at,u.id AS uid,u.handle,u.display_name,u.verified`;
const shape = (r: Record<string, unknown>): ListingRow => ({ id: Number(r.id), name: r.name as string, description: r.description as string, mode: r.mode as "open" | "protected", price_toman: Number(r.price_toman),
  is_strategy: !!r.is_strategy, version: Number(r.version), installs: Number(r.installs), likes: Number(r.likes), created_at: r.created_at as string, updated_at: r.updated_at as string,
  author: { id: Number(r.uid), handle: r.handle as string | null, name: r.display_name as string, verified: !!r.verified } });

export async function list(o: { sort: "popular" | "new"; kind?: "strategy" | "indicator"; q?: string; user?: number }) {
  const w = ["NOT l.hidden", "u.banned_at IS NULL"]; const p: unknown[] = [];
  if (o.kind) w.push(o.kind === "strategy" ? "l.is_strategy" : "NOT l.is_strategy");
  if (o.q) { p.push(`%${o.q}%`); w.push(`(l.name ILIKE $${p.length} OR l.description ILIKE $${p.length})`); }
  if (o.user) { p.push(o.user); w.push(`l.user_id=$${p.length}`); }
  const r = await db.query(`SELECT ${COLS} FROM listings l JOIN users u ON u.id=l.user_id WHERE ${w.join(" AND ")} ORDER BY ${o.sort === "new" ? "l.id DESC" : "l.installs*2 + l.likes DESC, l.id DESC"} LIMIT 60`, p);
  return r.rows.map(shape);
}
export async function get(id: number) {
  const r = await db.query(`SELECT ${COLS},l.hidden,l.code FROM listings l JOIN users u ON u.id=l.user_id WHERE l.id=$1`, [id]);
  const row = r.rows[0]; if (!row) return null;
  return { ...shape(row), hidden: !!row.hidden, userId: Number(row.uid), code: () => open<{ code: string }>(row.code, `ls:${id}`).code };
}
/** May this user run the listing? Owner, free listings, or a recorded purchase. */
export async function canRun(id: number, userId: number) {
  const l = (await db.query("SELECT user_id,price_toman,hidden FROM listings WHERE id=$1", [id])).rows[0]; if (!l) return false;
  if (Number(l.user_id) === userId) return true; if (l.hidden) return false;
  if (Number(l.price_toman) === 0) return true;
  return !!(await db.query("SELECT 1 FROM listing_access WHERE user_id=$1 AND listing_id=$2", [userId, id])).rowCount;
}
/** Code for server-side execution only (backtest, preview, bots). Callers must have checked canRun. */
export async function runCode(id: number): Promise<string | null> {
  const r = (await db.query("SELECT code FROM listings WHERE id=$1", [id])).rows[0];
  return r ? open<{ code: string }>(r.code, `ls:${id}`).code : null;
}
export async function create(userId: number, d: { name: string; description: string; mode: "open" | "protected"; price: number; code: string; isStrategy: boolean }) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const r = await c.query("INSERT INTO listings(user_id,name,description,mode,price_toman,code,is_strategy) VALUES($1,$2,$3,$4,$5,'\\x00',$6) RETURNING id", [userId, d.name, d.description, d.mode, d.price, d.isStrategy]);
    const id = Number(r.rows[0].id);
    await c.query("UPDATE listings SET code=$2 WHERE id=$1", [id, seal({ code: d.code }, `ls:${id}`)]);
    await c.query("COMMIT"); return id;
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}
export async function updateCode(id: number, userId: number, code: string, isStrategy: boolean) {
  const r = await db.query("UPDATE listings SET code=$3, is_strategy=$4, version=version+1, updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING version", [id, userId, seal({ code }, `ls:${id}`), isStrategy]);
  return r.rows[0] ? Number(r.rows[0].version) : null;
}
