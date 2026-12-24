import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin, limited, ip } from "@/lib/server/http";
import { member, postBlock, autoReport, notify, isMod, modLog } from "@/lib/server/social";
import { scan } from "@/lib/social/moderation";
import { findInstrument } from "@/lib/market/instruments";
import { slugOk } from "@/lib/learn/slug";

const KINDS = ["idea", "symbol", "article", "listing"] as const;
const refOk = (kind: string, ref: string) => (kind === "symbol" ? !!findInstrument(ref) : kind === "article" ? slugOk(ref) : /^\d{1,18}$/.test(ref));

/** Comments for one thing (an idea, a symbol's discussion room, an article, a marketplace script). */
export async function GET(req: NextRequest) {
  if (limited(`cm:${ip(req)}`, 120, 60_000)) return bad("too many requests", 429);
  const q = req.nextUrl.searchParams; const kind = q.get("kind") || ""; const ref = (q.get("ref") || "").toUpperCase().replace(/^(\d+)$/, "$1");
  const r0 = kind === "article" ? (q.get("ref") || "") : ref;
  if (!(KINDS as readonly string[]).includes(kind) || !refOk(kind, r0)) return bad("درخواست نامعتبر است");
  const m = await member(); const after = Number(q.get("after")) || 0;
  const r = await db.query(`SELECT c.id,c.parent_id,c.body,c.likes,c.created_at,c.deleted_at IS NOT NULL AS deleted,u.id AS uid,u.handle,u.display_name,u.verified,
      ${m ? `EXISTS(SELECT 1 FROM likes l WHERE l.user_id=${Number(m.id)} AND l.kind='comment' AND l.ref_id=c.id)` : "false"} AS liked
    FROM comments c JOIN users u ON u.id=c.user_id
    WHERE c.kind=$1 AND c.ref=$2 AND NOT c.hidden AND u.banned_at IS NULL AND c.id > $3 ${m ? "AND c.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id=$4)" : ""}
    ORDER BY c.id LIMIT 300`, m ? [kind, r0, after, m.id] : [kind, r0, after]);
  return NextResponse.json(r.rows.map((x) => ({ id: Number(x.id), parent: x.parent_id && Number(x.parent_id), body: x.deleted ? "" : x.body, deleted: x.deleted, likes: x.likes, liked: x.liked, at: x.created_at,
    author: { id: Number(x.uid), handle: x.handle, name: x.display_name, verified: x.verified }, mine: m?.id === Number(x.uid) })));
}

const Body = z.object({ kind: z.enum(KINDS), ref: z.string().max(80), body: z.string().trim().min(2).max(2000), parent: z.number().int().optional() });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("برای نوشتن نظر وارد شوید", 401);
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return bad("ورودی نامعتبر");
  const { kind, body, parent } = b.data; const ref = kind === "article" ? b.data.ref : b.data.ref.toUpperCase();
  if (!refOk(kind, ref)) return bad("مقصد نامعتبر");
  const block = await postBlock(m, "comment"); if (block) return bad(block, 403);
  const v = scan(body); if (v.action === "block") return bad(v.message!, 422);
  let owner: number | null = null; let link = "";
  if (kind === "idea") {
    const i = (await db.query("SELECT user_id,title FROM ideas WHERE id=$1 AND deleted_at IS NULL AND NOT hidden", [ref])).rows[0]; if (!i) return bad("تحلیل پیدا نشد", 404);
    if ((await db.query("SELECT 1 FROM blocks WHERE user_id=$1 AND blocked_id=$2", [i.user_id, m.id])).rowCount) return bad("نویسنده امکان نظر شما را بسته است", 403);
    owner = Number(i.user_id); link = `/ideas/${ref}`;
  } else if (kind === "listing") {
    const l = (await db.query("SELECT user_id FROM listings WHERE id=$1 AND NOT hidden", [ref])).rows[0]; if (!l) return bad("اسکریپت پیدا نشد", 404);
    owner = Number(l.user_id); link = `/market-scripts/${ref}`;
  } else if (kind === "article") {
    if (!(await db.query("SELECT 1 FROM articles WHERE slug=$1 AND status='published'", [ref])).rowCount) return bad("مقاله پیدا نشد", 404);
    link = `/learn/${ref}`;
  } else link = `/ideas?symbol=${ref}`;
  if (parent && !(await db.query("SELECT 1 FROM comments WHERE id=$1 AND kind=$2 AND ref=$3", [parent, kind, ref])).rowCount) return bad("پاسخ به نظر نامعتبر");
  const r = await db.query("INSERT INTO comments(user_id,kind,ref,parent_id,body) VALUES($1,$2,$3,$4,$5) RETURNING id", [m.id, kind, ref, parent ?? null, body]);
  const id = Number(r.rows[0].id);
  if (kind === "idea") await db.query("UPDATE ideas SET comments=comments+1 WHERE id=$1", [ref]);
  if (v.action === "review") await autoReport("comment", id, v.flags.includes("advice") ? "advice" : "spam", `فیلتر خودکار: ${v.flags.join(", ")}`, 2);
  if (owner && owner !== m.id) await notify(owner, `${m.displayName} نظر داد: ${body.slice(0, 80)}`, link);
  if (parent) { const pu = (await db.query("SELECT user_id FROM comments WHERE id=$1", [parent])).rows[0]; if (pu && Number(pu.user_id) !== m.id && Number(pu.user_id) !== owner) await notify(Number(pu.user_id), `${m.displayName} به نظر شما پاسخ داد`, link); }
  return NextResponse.json({ id });
}

/** Like toggle (?like=id) or delete own comment (?id=). Moderators can delete any. */
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const id = Number(req.nextUrl.searchParams.get("id"));
  const r = await db.query(`UPDATE comments SET deleted_at=now() WHERE id=$1 AND deleted_at IS NULL ${isMod(m) ? "" : "AND user_id=$2"} RETURNING kind,ref`, isMod(m) ? [id] : [id, m.id]);
  if (r.rows[0]?.kind === "idea") await db.query("UPDATE ideas SET comments=greatest(0,comments-1) WHERE id=$1", [r.rows[0].ref]);
  if (r.rowCount && isMod(m)) await modLog(m.id, "delete", "comment", id);
  return NextResponse.json({ ok: !!r.rowCount });
}
export async function PUT(req: NextRequest) { // like toggle
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const id = Number(req.nextUrl.searchParams.get("like")); if (!id) return bad("درخواست نامعتبر است");
  const ins = await db.query("INSERT INTO likes(user_id,kind,ref_id) SELECT $1,'comment',$2 WHERE EXISTS(SELECT 1 FROM comments WHERE id=$2) ON CONFLICT DO NOTHING RETURNING 1", [m.id, id]);
  if (ins.rowCount) await db.query("UPDATE comments SET likes=likes+1 WHERE id=$1", [id]);
  else { await db.query("DELETE FROM likes WHERE user_id=$1 AND kind='comment' AND ref_id=$2", [m.id, id]); await db.query("UPDATE comments SET likes=greatest(0,likes-1) WHERE id=$1", [id]); }
  return NextResponse.json({ liked: !!ins.rowCount });
}
