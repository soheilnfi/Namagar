// User scripts are encrypted at rest like portfolios (spec §7: code is the author's property; a
// database dump alone does not reveal it). Every save keeps a version; the last 20 are kept.
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { seal, open } from "./crypto";

export type ScriptDoc = { name: string; code: string };
const KEEP = 20;

export async function listScripts(userId: number) {
  const r = await db.query("SELECT id,payload,version,updated_at FROM scripts WHERE user_id=$1 ORDER BY updated_at DESC", [userId]);
  return r.rows.map((x) => { const d = open<ScriptDoc>(x.payload, `sc:${x.id}`); return { id: x.id as string, name: d.name, version: x.version as number, updated: x.updated_at, lines: d.code.split("\n").length }; });
}
export async function getScript(userId: number, id: string, version?: number): Promise<(ScriptDoc & { id: string; version: number }) | null> {
  const r = await db.query("SELECT payload,version FROM scripts WHERE id=$1 AND user_id=$2", [id, userId]); const row = r.rows[0]; if (!row) return null;
  if (version && version !== row.version) {
    const v = await db.query("SELECT payload FROM script_versions WHERE script_id=$1 AND version=$2", [id, version]); if (!v.rows[0]) return null;
    return { id, version, ...open<ScriptDoc>(v.rows[0].payload, `sv:${id}:${version}`) };
  }
  return { id, version: row.version, ...open<ScriptDoc>(row.payload, `sc:${id}`) };
}
export async function versions(userId: number, id: string) {
  const r = await db.query("SELECT v.version,v.created_at FROM script_versions v JOIN scripts s ON s.id=v.script_id WHERE s.id=$1 AND s.user_id=$2 ORDER BY v.version DESC", [id, userId]);
  return r.rows.map((x) => ({ version: x.version as number, created: x.created_at }));
}
/** Create (no id) or update. Returns null when the plan's script limit is reached. */
export async function saveScript(userId: number, doc: ScriptDoc, max: number, id?: string): Promise<{ id: string; version: number } | null> {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    let sid = id, version = 1;
    if (sid) {
      const r = await c.query("UPDATE scripts SET version=version+1, updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING version", [sid, userId]);
      if (!r.rows[0]) { await c.query("ROLLBACK"); return null; }
      version = r.rows[0].version;
      await c.query("UPDATE scripts SET payload=$1 WHERE id=$2", [seal(doc, `sc:${sid}`), sid]);
    } else {
      sid = randomUUID();
      const r = await c.query("INSERT INTO scripts(id,user_id,payload) SELECT $1,$2,$3 WHERE (SELECT count(*) FROM scripts WHERE user_id=$2) < $4 RETURNING id", [sid, userId, seal(doc, `sc:${sid}`), max]);
      if (!r.rows[0]) { await c.query("ROLLBACK"); return null; }
    }
    await c.query("INSERT INTO script_versions(script_id,version,payload) VALUES($1,$2,$3)", [sid, version, seal(doc, `sv:${sid}:${version}`)]);
    await c.query("DELETE FROM script_versions WHERE script_id=$1 AND version <= $2", [sid, version - KEEP]);
    await c.query("COMMIT");
    return { id: sid, version };
  } catch (e) { await c.query("ROLLBACK").catch(() => 0); throw e; } finally { c.release(); }
}
export async function deleteScript(userId: number, id: string) { await db.query("DELETE FROM scripts WHERE id=$1 AND user_id=$2", [id, userId]); }
