// Live chat room per symbol or sector (spec §12). Polled by the client; filtered like comments.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { member, postBlock, autoReport, blockedBy } from "@/lib/server/social";
import { getSetting } from "@/lib/server/settings";
import { scan } from "@/lib/social/moderation";
import { findInstrument } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";

async function roomOk(room: string) { if (/^s:[\p{L}\p{N} ‌\-]{2,40}$/u.test(room)) return true; await syncInstruments(); return !!findInstrument(room); }

export async function GET(req: NextRequest) {
  const room = req.nextUrl.searchParams.get("room") ?? ""; if (!(await roomOk(room))) return bad("اتاق نامعتبر", 404);
  const after = Number(req.nextUrl.searchParams.get("after")) || 0; const m = await member(); const blocked = await blockedBy(m?.id);
  const r = await db.query(`SELECT r.id,r.body,r.created_at,u.id AS uid,u.handle,u.display_name,u.verified FROM room_messages r JOIN users u ON u.id=r.user_id
    WHERE r.room=$1 AND NOT r.hidden AND u.banned_at IS NULL AND r.id>$2 AND NOT (r.user_id = ANY($3::bigint[])) ORDER BY r.id DESC LIMIT 80`, [room, after, blocked]);
  const online = Number((await db.query("SELECT count(DISTINCT user_id) FROM room_messages WHERE room=$1 AND created_at > now()-interval '15 minutes'", [room])).rows[0].count);
  return NextResponse.json({ room, online, messages: r.rows.reverse().map((x) => ({ id: Number(x.id), body: x.body, at: x.created_at, mine: m?.id === Number(x.uid), author: { id: Number(x.uid), handle: x.handle, name: x.display_name, verified: !!x.verified } })) });
}
const Post = z.object({ room: z.string().max(45), body: z.string().trim().min(1).max(500) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const p = Post.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("پیام ۱ تا ۵۰۰ نویسه");
  if (!(await roomOk(p.data.room))) return bad("اتاق نامعتبر", 404);
  const why = await postBlock(m, "comment"); if (why) return bad(why, 403);
  const cfg = await getSetting("social"); if (limited(`room:${m.id}`, cfg.roomPerMinute, 60_000)) return bad("آرام‌تر! چند ثانیه صبر کنید", 429);
  const v = scan(p.data.body); if (v.action === "block") return bad(v.message ?? "این پیام مجاز نیست");
  const id = Number((await db.query("INSERT INTO room_messages(room,user_id,body) VALUES($1,$2,$3) RETURNING id", [p.data.room, m.id, p.data.body])).rows[0].id);
  if (v.action === "review") await autoReport("room", id, v.flags.includes("advice") ? "advice" : "spam", `فیلتر خودکار: ${v.flags.join(",")}`, v.flags.includes("advice") ? 4 : 2);
  return NextResponse.json({ ok: true, id });
}
