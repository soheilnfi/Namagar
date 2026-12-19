import { db } from "./db";

export type IdeaRow = {
  id: number; title: string; symbol: string; symbol_name: string; tf: string; direction: string; entry: number; target: number | null; stop: number | null;
  status: string; resolved_price: number | null; resolved_at: string | null; horizon_at: string; likes: number; comments: number; views: number; created_at: string; edits: number;
  thumb: number[]; reshares: number; author: { id: number; handle: string; name: string; verified: boolean }; liked?: boolean; saved?: boolean; reshared?: boolean;
};
const COLS = `i.id,i.title,i.symbol,i.symbol_name,i.tf,i.direction,i.entry::float8 AS entry,i.target::float8 AS target,i.stop::float8 AS stop,i.status,
  i.resolved_price::float8 AS resolved_price,i.resolved_at,i.horizon_at,i.likes,i.comments,i.views,i.reshares,i.created_at,i.edits,coalesce(i.chart->'thumb','[]'::jsonb) AS thumb,
  u.id AS uid,u.handle,u.display_name,u.verified`;
export const shape = (r: Record<string, unknown>): IdeaRow => ({
  id: Number(r.id), title: r.title as string, symbol: r.symbol as string, symbol_name: r.symbol_name as string, tf: r.tf as string, direction: r.direction as string,
  entry: r.entry as number, target: r.target as number | null, stop: r.stop as number | null, status: r.status as string, resolved_price: r.resolved_price as number | null,
  resolved_at: r.resolved_at as string | null, horizon_at: r.horizon_at as string, likes: r.likes as number, reshares: Number(r.reshares ?? 0), comments: r.comments as number, views: r.views as number,
  created_at: r.created_at as string, edits: r.edits as number, thumb: r.thumb as number[],
  author: { id: Number(r.uid), handle: r.handle as string, name: r.display_name as string, verified: !!r.verified },
  ...(r.liked !== undefined ? { liked: !!r.liked, saved: !!r.saved, reshared: !!r.reshared } : {}),
});
const viewerCols = (viewer?: number) => viewer
  ? `,EXISTS(SELECT 1 FROM likes l WHERE l.user_id=${Number(viewer)} AND l.kind='idea' AND l.ref_id=i.id) AS liked,EXISTS(SELECT 1 FROM saves s WHERE s.user_id=${Number(viewer)} AND s.idea_id=i.id) AS saved,EXISTS(SELECT 1 FROM reshares rs WHERE rs.user_id=${Number(viewer)} AND rs.idea_id=i.id) AS reshared`
  : "";

export type Feed = "latest" | "popular" | "following" | "saved";
export async function listIdeas(o: { feed: Feed; viewer?: number; symbol?: string; market?: string; user?: number; status?: string; before?: number; limit?: number }) {
  const w: string[] = ["NOT i.hidden", "i.deleted_at IS NULL", "u.banned_at IS NULL"]; const p: unknown[] = [];
  const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.split("$?").join(`$${p.length}`)); };
  if (o.viewer) add("i.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id=$?)", o.viewer);
  if (o.symbol) add("i.symbol=$?", o.symbol);
  if (o.user) add("i.user_id=$?", o.user);
  if (o.status === "open") w.push("i.status='open'"); else if (o.status === "resolved") w.push("i.status<>'open'");
  if (o.market === "stock") w.push("i.symbol LIKE 'TSE%'");
  else if (o.market === "crypto") w.push("(i.symbol LIKE '%USDT' OR i.symbol LIKE '%IRT') AND i.symbol NOT LIKE 'TSE%'");
  else if (o.market === "gold") w.push("(i.symbol LIKE 'XAU%' OR i.symbol LIKE 'SEKKEH%' OR i.symbol LIKE 'GOLD%' OR i.symbol LIKE 'XAG%')");
  if (o.feed === "following" && o.viewer) add("(i.user_id IN (SELECT target::bigint FROM follows WHERE follower_id=$? AND kind='user') OR i.symbol IN (SELECT target FROM follows WHERE follower_id=$? AND kind='symbol') OR i.id IN (SELECT idea_id FROM reshares WHERE user_id IN (SELECT target::bigint FROM follows WHERE follower_id=$? AND kind='user')))", o.viewer);
  if (o.feed === "saved" && o.viewer) add("i.id IN (SELECT idea_id FROM saves WHERE user_id=$?)", o.viewer);
  if (o.before) add("i.id < $?", o.before);
  const order = o.feed === "popular" ? "(i.likes*3 + i.comments*2 + i.views/20.0) / power(extract(epoch FROM now()-i.created_at)/3600 + 2, 1.3) DESC" : "i.id DESC";
  if (o.feed === "popular") w.push("i.created_at > now() - interval '30 days'");
  p.push(Math.min(50, o.limit ?? 20));
  const r = await db.query(`SELECT ${COLS}${viewerCols(o.viewer)} FROM ideas i JOIN users u ON u.id=i.user_id WHERE ${w.join(" AND ")} ORDER BY ${order} LIMIT $${p.length}`, p);
  return r.rows.map(shape);
}

export async function getIdea(id: number, viewer?: number) {
  const r = await db.query(`SELECT ${COLS},i.body,i.chart,i.hidden,i.deleted_at,i.user_id${viewerCols(viewer)} FROM ideas i JOIN users u ON u.id=i.user_id WHERE i.id=$1`, [id]);
  if (!r.rows[0]) return null;
  const row = r.rows[0];
  const updates = (await db.query("SELECT id,body,price::float8 AS price,created_at FROM idea_updates WHERE idea_id=$1 ORDER BY id", [id])).rows;
  const revisions = (await db.query("SELECT n,title,body,created_at FROM idea_revisions WHERE idea_id=$1 ORDER BY n", [id])).rows;
  return { ...shape(row), body: row.body as string, chart: row.chart, hidden: row.hidden as boolean, deleted: !!row.deleted_at, userId: Number(row.user_id), updates, revisions };
}

/** Analyst record over every idea ever published (deleted ones included, so deleting losers changes nothing). */
export async function stats(userId: number) {
  const r = (await db.query(`SELECT count(*) FILTER (WHERE deleted_at IS NULL AND NOT hidden) AS ideas,
      count(*) FILTER (WHERE status='target') AS hits, count(*) FILTER (WHERE status='stop') AS stops,
      count(*) FILTER (WHERE status='expired') AS expired, count(*) FILTER (WHERE status='open') AS open,
      avg(CASE WHEN status<>'open' AND direction='long' THEN (resolved_price/entry-1)*100
               WHEN status<>'open' AND direction='short' THEN (entry/resolved_price-1)*100 END)::float8 AS avg_ret
    FROM ideas WHERE user_id=$1`, [userId])).rows[0];
  const followers = Number((await db.query("SELECT count(*) FROM follows WHERE kind='user' AND target=$1", [String(userId)])).rows[0].count);
  const following = Number((await db.query("SELECT count(*) FROM follows WHERE follower_id=$1", [userId])).rows[0].count);
  const n = Number(r.hits) + Number(r.stops);
  return { ideas: Number(r.ideas), hits: Number(r.hits), stops: Number(r.stops), expired: Number(r.expired), open: Number(r.open), hitRate: n ? Number(r.hits) / n : null, avgReturn: r.avg_ret as number | null, followers, following };
}
