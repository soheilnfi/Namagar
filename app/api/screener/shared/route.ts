// Shared filters: public library, private links, copy, rating and comments (spec §6).
// Shared filters carry only the definition (code + conditions) and plain-text description; owners are shown by name.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";

const COLS = `s.id, s.name, s.definition, s.description, s.category, s.copies, s.share_token AS token, s.visibility, s.updated_at,
  u.display_name AS author, u.handle, (SELECT round(avg(stars)::numeric,1)::float8 FROM screener_ratings r WHERE r.screener_id=s.id) AS rating,
  (SELECT count(*)::int FROM screener_ratings r WHERE r.screener_id=s.id) AS votes, (SELECT count(*)::int FROM screener_comments c WHERE c.screener_id=s.id) AS comments`;
export async function GET(req: NextRequest) {
  if (limited(`scrs:${ip(req)}`, 120, 60_000)) return bad("درخواست زیاد است", 429);
  const q = req.nextUrl.searchParams; const token = q.get("token");
  if (token) {
    if (!/^[\w-]{8,20}$/.test(token)) return bad("bad token");
    const s = (await db.query(`SELECT ${COLS} FROM saved_screeners s JOIN users u ON u.id=s.user_id WHERE s.share_token=$1 AND s.visibility<>'private' AND u.deleted_at IS NULL`, [token])).rows[0];
    if (!s) return bad("این فیلتر پیدا نشد یا دیگر به اشتراک گذاشته نمی‌شود", 404);
    const me = await currentUser();
    const comments = (await db.query("SELECT c.id, c.body, c.created_at, u.display_name AS author FROM screener_comments c JOIN users u ON u.id=c.user_id WHERE c.screener_id=$1 ORDER BY c.created_at DESC LIMIT 100", [s.id])).rows;
    const mine = me ? (await db.query("SELECT stars FROM screener_ratings WHERE screener_id=$1 AND user_id=$2", [s.id, me.id])).rows[0]?.stars ?? null : null;
    return NextResponse.json({ ...s, comments: comments.map((c) => ({ ...c, id: Number(c.id) })), myStars: mine });
  }
  const cat = q.get("category"); const sort = q.get("sort") === "new" ? "s.updated_at DESC" : q.get("sort") === "copies" ? "s.copies DESC" : "rating DESC NULLS LAST, s.copies DESC";
  const term = (q.get("q") ?? "").slice(0, 60);
  const r = await db.query(`SELECT ${COLS} FROM saved_screeners s JOIN users u ON u.id=s.user_id WHERE s.visibility='public' AND u.deleted_at IS NULL AND u.banned_at IS NULL
    AND ($1::text IS NULL OR s.category=$1) AND ($2='' OR s.name ILIKE '%'||$2||'%' OR s.description ILIKE '%'||$2||'%') ORDER BY ${sort} LIMIT 60`, [cat, term.replace(/[%_\\]/g, "")]);
  return NextResponse.json(r.rows);
}
const A = z.discriminatedUnion("act", [
  z.object({ act: z.literal("copy"), token: z.string().regex(/^[\w-]{8,20}$/) }),
  z.object({ act: z.literal("rate"), token: z.string().regex(/^[\w-]{8,20}$/), stars: z.number().int().min(1).max(5) }),
  z.object({ act: z.literal("comment"), token: z.string().regex(/^[\w-]{8,20}$/), body: z.string().trim().min(1).max(1000) }),
  z.object({ act: z.literal("deleteComment"), id: z.number().int() }),
]);
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("برای این کار وارد شوید", 401);
  if (limited(`scrp:${u.id}`, 30, 600_000)) return bad("درخواست زیاد است", 429);
  const p = A.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const d = p.data;
  if (d.act === "deleteComment") { // author of the comment or owner of the filter
    await db.query("DELETE FROM screener_comments c USING saved_screeners s WHERE c.id=$1 AND s.id=c.screener_id AND (c.user_id=$2 OR s.user_id=$2)", [d.id, u.id]);
    return NextResponse.json({ ok: true });
  }
  const s = (await db.query("SELECT id, user_id, name, definition FROM saved_screeners WHERE share_token=$1 AND visibility<>'private'", [d.token])).rows[0];
  if (!s) return bad("فیلتر پیدا نشد", 404);
  if (d.act === "copy") {
    const { limits, scope } = await userPlan(u.id);
    const r = await db.query(`INSERT INTO saved_screeners(user_id,name,definition) SELECT $1,$2,$3 WHERE (SELECT count(*) FROM saved_screeners WHERE user_id=$1) < $4 RETURNING id`, [u.id, `${s.name} (کپی)`.slice(0, 60), s.definition, limits.screenerSaved]);
    if (!r.rows[0]) return bad(`سقف فیلتر ذخیره‌شده ${scope} ${limits.screenerSaved} است`, 402);
    if (Number(s.user_id) !== u.id) await db.query("UPDATE saved_screeners SET copies=copies+1 WHERE id=$1", [s.id]);
    return NextResponse.json({ id: r.rows[0].id });
  }
  if (Number(s.user_id) === u.id) return bad("به فیلتر خودتان نمی‌توانید امتیاز یا نظر بدهید");
  if (d.act === "rate") await db.query("INSERT INTO screener_ratings(screener_id,user_id,stars) VALUES($1,$2,$3) ON CONFLICT (screener_id,user_id) DO UPDATE SET stars=EXCLUDED.stars", [s.id, u.id, d.stars]);
  if (d.act === "comment") await db.query("INSERT INTO screener_comments(screener_id,user_id,body) VALUES($1,$2,$3)", [s.id, u.id, d.body.replace(/[\u0000-\u0008\u000b-\u001f\u007f‪-‮⁦-⁩]/g, "")]);
  return NextResponse.json({ ok: true });
}
