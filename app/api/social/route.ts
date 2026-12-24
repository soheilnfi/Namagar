// Follow / block / report, and the signed-in member's own public profile.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { member, notify } from "@/lib/server/social";
import { handleError, scan, nameError } from "@/lib/social/moderation";
import { ARTICLES } from "@/lib/learn/content";
import { findInstrument } from "@/lib/market/instruments";

export async function GET() {
  const m = await member(); if (!m) return NextResponse.json(null);
  const r = (await db.query("SELECT handle,bio,display_name FROM users WHERE id=$1", [m.id])).rows[0];
  const follows = (await db.query("SELECT kind,target FROM follows WHERE follower_id=$1", [m.id])).rows;
  const blocks = (await db.query("SELECT b.blocked_id AS id,u.handle,u.display_name FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=$1", [m.id])).rows;
  return NextResponse.json({ id: m.id, handle: r.handle, bio: r.bio, displayName: r.display_name, role: m.role, verified: m.verified, follows, blocks });
}

const Act = z.discriminatedUnion("act", [
  z.object({ act: z.literal("follow"), kind: z.enum(["user", "symbol"]), target: z.string().max(30) }),
  z.object({ act: z.literal("block"), user: z.number().int() }),
  z.object({ act: z.literal("report"), kind: z.enum(["idea", "comment", "user", "listing", "article", "room", "news"]), ref: z.string().max(40), reason: z.enum(["advice", "spam", "channel", "abuse", "impersonation", "manipulation", "other"]), note: z.string().max(500).default("") }),
  z.object({ act: z.literal("profile"), handle: z.string().max(20), bio: z.string().max(400), displayName: z.string().trim().min(2).max(40) }),
]);
const TABLE = { idea: "ideas", comment: "comments", user: "users", listing: "listings", room: "room_messages", news: "news_items" } as const;
/** A report must point at something that exists: the queue looks every one of them up. */
async function reportable(kind: keyof typeof TABLE | "article", ref: string) {
  if (kind === "article") return ARTICLES.some((x) => x.slug === ref) || !!(await db.query("SELECT 1 FROM articles WHERE slug=$1", [ref])).rowCount;
  return /^\d{1,18}$/.test(ref) && !!(await db.query(`SELECT 1 FROM ${TABLE[kind]} WHERE id=$1`, [ref])).rowCount;
}
const PRIORITY: Record<string, number> = { manipulation: 5, advice: 4, impersonation: 4, channel: 3, abuse: 3, spam: 2, other: 1 };

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  if (limited(`soc:${m.id}`, 60, 60_000)) return bad("درخواست زیاد است", 429);
  const p = Act.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const a = p.data;
  if (a.act === "follow") {
    const target = a.kind === "symbol" ? a.target.toUpperCase() : String(Number(a.target));
    if (a.kind === "symbol" ? !findInstrument(target) : !(await db.query("SELECT 1 FROM users WHERE id=$1 AND handle IS NOT NULL", [target])).rowCount) return bad("مقصد پیدا نشد", 404);
    if (a.kind === "user" && Number(target) === m.id) return bad("خودتان را نمی‌توانید دنبال کنید");
    const ins = await db.query("INSERT INTO follows(follower_id,kind,target) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1", [m.id, a.kind, target]);
    if (!ins.rowCount) await db.query("DELETE FROM follows WHERE follower_id=$1 AND kind=$2 AND target=$3", [m.id, a.kind, target]);
    else if (a.kind === "user") await notify(Number(target), `${m.displayName} شما را دنبال کرد`, m.handle ? `/u/${m.handle}` : "/ideas");
    return NextResponse.json({ following: !!ins.rowCount });
  }
  if (a.act === "block") {
    if (a.user === m.id) return bad("درخواست نامعتبر است");
    const ins = await db.query("INSERT INTO blocks(user_id,blocked_id) SELECT $1,$2 WHERE EXISTS(SELECT 1 FROM users WHERE id=$2) ON CONFLICT DO NOTHING RETURNING 1", [m.id, a.user]);
    if (!ins.rowCount) await db.query("DELETE FROM blocks WHERE user_id=$1 AND blocked_id=$2", [m.id, a.user]);
    else await db.query("DELETE FROM follows WHERE (follower_id=$1 AND kind='user' AND target=$2) OR (follower_id=$3 AND kind='user' AND target=$4)", [m.id, String(a.user), a.user, String(m.id)]);
    return NextResponse.json({ blocked: !!ins.rowCount });
  }
  if (a.act === "report") {
    if (!(await reportable(a.kind, a.ref))) return bad("مورد گزارش‌شده پیدا نشد");
    // several reports on the same thing raise its priority
    await db.query(`INSERT INTO reports(reporter_id,kind,ref,reason,note,priority) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [m.id, a.kind, a.ref, a.reason, a.note, PRIORITY[a.reason]]);
    await db.query("UPDATE reports SET priority=priority+1 WHERE kind=$1 AND ref=$2 AND status='open' AND reporter_id IS DISTINCT FROM $3", [a.kind, a.ref, m.id]);
    return NextResponse.json({ ok: true });
  }
  // profile
  const verified = (await db.query("SELECT handle FROM users WHERE verified AND handle IS NOT NULL AND id<>$1", [m.id])).rows.map((r) => r.handle as string);
  const he = handleError(a.handle, verified); if (he) return bad(he);
  const v = scan(a.bio); if (v.action !== "allow") return bad(v.message ?? "معرفی نباید پیوند بیرونی، شماره یا دعوت به کانال داشته باشد", 422);
  const ne = nameError(a.displayName, m.verified); if (ne) return bad(ne, 422);
  try { await db.query("UPDATE users SET handle=$2,bio=$3,display_name=$4 WHERE id=$1", [m.id, a.handle, a.bio, a.displayName]); }
  catch { return bad("این شناسه قبلاً گرفته شده است"); }
  return NextResponse.json({ ok: true });
}
