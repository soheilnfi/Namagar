// Moderation queue (spec §12, §17). Every action is written to the append-only mod_log.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/http";
import { adminLog, isErr, staff } from "@/lib/server/admin";
import { mayManage } from "@/lib/admin/roles";
import { member, isMod, modLog, notify } from "@/lib/server/social";

async function preview(kind: string, ref: string) {
  const q = kind === "idea" ? "SELECT i.title AS t, i.body AS b, i.hidden, u.id AS uid, u.handle, u.display_name FROM ideas i JOIN users u ON u.id=i.user_id WHERE i.id=$1"
    : kind === "comment" ? "SELECT '' AS t, c.body AS b, c.hidden, u.id AS uid, u.handle, u.display_name, c.kind AS ck, c.ref AS cr FROM comments c JOIN users u ON u.id=c.user_id WHERE c.id=$1"
    : kind === "listing" ? "SELECT l.name AS t, l.description AS b, l.hidden, u.id AS uid, u.handle, u.display_name FROM listings l JOIN users u ON u.id=l.user_id WHERE l.id=$1"
    : kind === "article" ? "SELECT a.title AS t, a.summary AS b, a.status='hidden' AS hidden, u.id AS uid, u.handle, u.display_name FROM articles a LEFT JOIN users u ON u.id=a.author_id WHERE a.slug=$1"
    : kind === "room" ? "SELECT r.room AS t, r.body AS b, r.hidden, u.id AS uid, u.handle, u.display_name FROM room_messages r JOIN users u ON u.id=r.user_id WHERE r.id=$1"
    : kind === "news" ? "SELECT n.title AS t, n.summary AS b, n.hidden, NULL AS uid, n.source AS handle, n.source AS display_name FROM news_items n WHERE n.id=$1"
    : "SELECT display_name AS t, bio AS b, banned_at IS NOT NULL AS hidden, id AS uid, handle, display_name FROM users WHERE id=$1";
  if (kind !== "article" && !/^\d{1,18}$/.test(ref)) return null;
  // one broken row must not take the whole queue down
  return db.query(q, [ref]).then((r) => r.rows[0] ?? null).catch((e) => { console.warn("mod preview", kind, ref, (e as Error).message); return null; });
}

export async function GET() {
  const m = await member(); if (!isMod(m)) return bad("forbidden", 403);
  const r = await db.query(`SELECT kind,ref,max(priority) AS priority,count(*) AS n,array_agg(DISTINCT reason) AS reasons,string_agg(nullif(note,''),' | ') AS notes,min(created_at) AS first
    FROM reports WHERE status='open' GROUP BY kind,ref ORDER BY max(priority) DESC, min(created_at) LIMIT 100`);
  const items = await Promise.all(r.rows.map(async (x) => ({ ...x, n: Number(x.n), item: await preview(x.kind, x.ref) })));
  const log = (await db.query("SELECT l.*, u.display_name AS actor FROM mod_log l LEFT JOIN users u ON u.id=l.actor_id ORDER BY l.id DESC LIMIT 50")).rows;
  return NextResponse.json({ items, log, admin: m!.role === "admin" });
}

const Body = z.object({
  action: z.enum(["dismiss", "hide", "unhide", "mute", "ban", "unban", "verify", "unverify"]),
  kind: z.enum(["idea", "comment", "user", "listing", "article", "room", "news"]), ref: z.string().max(80),
  days: z.number().int().min(1).max(365).optional(), note: z.string().max(500).default(""),
});
const TABLE: Record<string, string> = { idea: "ideas", comment: "comments", listing: "listings", room: "room_messages", news: "news_items" };

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!isMod(m)) return bad("forbidden", 403);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const { action, kind, ref, note } = p.data;
  const item = await preview(kind, ref); if (!item && action !== "dismiss") return bad("پیدا نشد", 404);
  const owner = item ? Number(item.uid) : null;
  if (owner === m!.id && ["mute", "ban", "unban"].includes(action)) return bad("روی حساب خودتان ممکن نیست");
  if (owner && ["mute", "ban", "unban"].includes(action)) {
    const target = (await db.query("SELECT role FROM users WHERE id=$1", [owner])).rows[0];
    if (target && !mayManage(m!.role, target.role)) return bad("این حساب از کارکنان است؛ فقط مدیر کل می‌تواند", 403);
  }
  // the blue badge is an admin decision, under the same checks as the panel (2FA, audit log)
  const admin = action === "verify" || action === "unverify" ? await staff(req, "usersWrite") : null;
  if (admin && isErr(admin)) return admin;
  if (admin && m!.role !== "admin") return bad("فقط مدیر کل", 403);
  switch (action) {
    case "hide": case "unhide":
      if (kind === "user") return bad("برای کاربر از مسدودسازی استفاده کنید");
      if (kind === "article") {
        // moderators withdraw a published article and put it back; drafts and the schedule belong to the content team
        const [to, from] = action === "hide" ? ["hidden", "published"] : ["published", "hidden"];
        const r = await db.query("UPDATE articles SET status=$2 WHERE slug=$1 AND status=$3 RETURNING 1", [ref, to, from]);
        if (!r.rowCount) return bad(action === "hide" ? "فقط مقاله‌ی منتشرشده پنهان می‌شود" : "این مقاله پنهان نشده است", 409);
      }
      else await db.query(`UPDATE ${TABLE[kind]} SET hidden=$2 WHERE id=$1`, [ref, action === "hide"]);
      if (action === "hide" && owner) await notify(owner, `یکی از محتواهای شما به دلیل نقض قواعد پنهان شد${note ? `: ${note}` : ""}`, "/rules");
      break;
    case "mute": if (owner) { await db.query("UPDATE users SET muted_until=now() + make_interval(days => $2) WHERE id=$1", [owner, p.data.days ?? 3]); await notify(owner, `امکان انتشار شما برای ${p.data.days ?? 3} روز بسته شد${note ? `: ${note}` : ""}`, "/rules"); } break;
    case "ban": if (owner) await db.query("UPDATE users SET banned_at=now() WHERE id=$1", [owner]); break;
    case "unban": if (owner) await db.query("UPDATE users SET banned_at=NULL, muted_until=NULL WHERE id=$1", [owner]); break;
    case "verify": case "unverify": if (owner && admin && !isErr(admin)) { await db.query("UPDATE users SET verified=$2 WHERE id=$1", [owner, action === "verify"]); await adminLog(admin, "user.verify", `user:${owner}`, null, { verified: action === "verify" }); } break;
  }
  await db.query("UPDATE reports SET status=$3, handled_by=$4, handled_at=now() WHERE kind=$1 AND ref=$2 AND status='open'", [kind, ref, action === "dismiss" ? "dismissed" : "actioned", m!.id]);
  await modLog(m!.id, action, kind, ref, [note, p.data.days && `${p.data.days}d`].filter(Boolean).join(" "));
  return NextResponse.json({ ok: true });
}
