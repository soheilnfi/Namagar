// Direct messages. GET: conversations, or one conversation (?thread=). POST: send.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { member, notify } from "@/lib/server/social";
import { getSetting } from "@/lib/server/settings";
import { dmBody, pair, strangerCap, UNANSWERED_MAX } from "@/lib/social/dm";

export async function GET(req: NextRequest) {
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const t = Number(req.nextUrl.searchParams.get("thread"));
  if (t) {
    const th = (await db.query("SELECT id,a,b FROM dm_threads WHERE id=$1 AND (a=$2 OR b=$2)", [t, m.id])).rows[0]; if (!th) return bad("گفت‌وگو پیدا نشد", 404);
    const other = Number(th.a) === m.id ? Number(th.b) : Number(th.a);
    const u = (await db.query("SELECT id,handle,display_name,verified FROM users WHERE id=$1", [other])).rows[0];
    const before = Number(req.nextUrl.searchParams.get("before")) || null;
    const msgs = (await db.query(`SELECT id,sender_id,body,created_at,read_at FROM dm_messages WHERE thread_id=$1 ${before ? "AND id<$2" : ""} ORDER BY id DESC LIMIT 50`, before ? [t, before] : [t])).rows.reverse();
    await db.query("UPDATE dm_messages SET read_at=now() WHERE thread_id=$1 AND sender_id<>$2 AND read_at IS NULL", [t, m.id]);
    const blocked = (await db.query("SELECT 1 FROM blocks WHERE (user_id=$1 AND blocked_id=$2) OR (user_id=$2 AND blocked_id=$1)", [m.id, other])).rowCount;
    return NextResponse.json({ thread: t, other: { id: other, handle: u?.handle, name: u?.display_name, verified: !!u?.verified }, blocked: !!blocked,
      messages: msgs.map((x) => ({ id: Number(x.id), mine: Number(x.sender_id) === m.id, body: x.body, at: x.created_at, read: !!x.read_at })) });
  }
  const r = await db.query(`SELECT t.id,t.last_at,u.id AS uid,u.handle,u.display_name,u.verified,
      (SELECT body FROM dm_messages WHERE thread_id=t.id ORDER BY id DESC LIMIT 1) AS last,
      (SELECT count(*) FROM dm_messages WHERE thread_id=t.id AND sender_id<>$1 AND read_at IS NULL)::int AS unread
    FROM dm_threads t JOIN users u ON u.id = CASE WHEN t.a=$1 THEN t.b ELSE t.a END
    WHERE (t.a=$1 OR t.b=$1) AND u.banned_at IS NULL ORDER BY t.last_at DESC LIMIT 100`, [m.id]);
  return NextResponse.json({ threads: r.rows.map((x) => ({ id: Number(x.id), at: x.last_at, last: String(x.last ?? "").slice(0, 120), unread: x.unread, other: { id: Number(x.uid), handle: x.handle, name: x.display_name, verified: !!x.verified } })) });
}

const Send = z.object({ to: z.string().max(30).optional(), thread: z.number().int().optional(), body: z.string().max(2000) }).refine((x) => x.to || x.thread);
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  if (m.banned) return bad("حساب شما از ارسال پیام منع شده است", 403);
  if (m.mutedUntil) return bad("امکان ارسال پیام فعلاً برای حساب شما بسته است", 403);
  if (!m.handle) return bad("اول در پروفایل یک شناسه‌ی عمومی انتخاب کنید");
  const p = Send.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const cfg = await getSetting("social");
  if (limited(`dm:${m.id}`, cfg.dmPerHour, 3600_000)) return bad("پیام‌ها پشت سر هم زیاد است؛ کمی بعد دوباره بفرستید", 429);
  const chk = dmBody(p.data.body); if (!chk.ok) return bad(chk.error);
  let other: number;
  if (p.data.thread) {
    const th = (await db.query("SELECT a,b FROM dm_threads WHERE id=$1 AND (a=$2 OR b=$2)", [p.data.thread, m.id])).rows[0]; if (!th) return bad("گفت‌وگو پیدا نشد", 404);
    other = Number(th.a) === m.id ? Number(th.b) : Number(th.a);
  } else {
    const u = (await db.query("SELECT id FROM users WHERE lower(handle)=lower($1) AND banned_at IS NULL", [p.data.to])).rows[0]; if (!u) return bad("کاربر پیدا نشد", 404);
    other = Number(u.id);
  }
  if (other === m.id) return bad("به خودتان نمی‌توانید پیام بدهید");
  if ((await db.query("SELECT 1 FROM blocks WHERE (user_id=$1 AND blocked_id=$2) OR (user_id=$2 AND blocked_id=$1)", [m.id, other])).rowCount) return bad("امکان پیام دادن به این کاربر نیست", 403);
  const [a, b] = pair(m.id, other);
  const follows = !!(await db.query("SELECT 1 FROM follows WHERE follower_id=$1 AND kind='user' AND target=$2", [other, String(m.id)])).rowCount;
  let th = (await db.query("SELECT id FROM dm_threads WHERE a=$1 AND b=$2", [a, b])).rows[0];
  const replied = th ? !!(await db.query("SELECT 1 FROM dm_messages WHERE thread_id=$1 AND sender_id=$2 LIMIT 1", [th.id, other])).rowCount : false;
  if (!follows && !replied) {
    if (!th) {
      const cap = strangerCap(cfg.dmStrangerPerDay, m.ageDays);
      const n = Number((await db.query(`SELECT count(*) FROM dm_threads t WHERE t.started_by=$1 AND t.id IN (SELECT thread_id FROM dm_messages WHERE sender_id=$1 AND created_at > now()-interval '1 day')
        AND NOT EXISTS (SELECT 1 FROM dm_messages x WHERE x.thread_id=t.id AND x.sender_id<>$1)`, [m.id])).rows[0].count);
      if (n >= cap) return bad(`سقف شروع گفت‌وگو با کسانی که شما را دنبال نمی‌کنند (${cap} در روز) پر شده است`, 429);
    } else {
      const mine = Number((await db.query("SELECT count(*) FROM dm_messages WHERE thread_id=$1 AND sender_id=$2", [th.id, m.id])).rows[0].count);
      if (mine >= UNANSWERED_MAX) return bad("تا وقتی پاسخ نداده، پیام بیشتری نمی‌توانید بفرستید", 429);
    }
  }
  if (!th) th = (await db.query("INSERT INTO dm_threads(a,b,started_by) VALUES($1,$2,$3) ON CONFLICT (a,b) DO UPDATE SET last_at=now() RETURNING id", [a, b, m.id])).rows[0];
  const pending = Number((await db.query("SELECT count(*) FROM dm_messages WHERE thread_id=$1 AND sender_id=$2 AND read_at IS NULL", [th.id, m.id])).rows[0].count);
  const ins = (await db.query("INSERT INTO dm_messages(thread_id,sender_id,body) VALUES($1,$2,$3) RETURNING id,created_at", [th.id, m.id, p.data.body.trim()])).rows[0];
  await db.query("UPDATE dm_threads SET last_at=now() WHERE id=$1", [th.id]);
  if (!pending) await notify(other, `پیام تازه از ${m.displayName}`, `/messages?t=${th.id}`);
  return NextResponse.json({ ok: true, thread: Number(th.id), id: Number(ins.id) });
}
