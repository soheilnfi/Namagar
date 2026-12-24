// Shared helpers for the social features: who is posting, limits, notifications, reports, the mod log.
import { db } from "./db";
import { currentUser } from "./auth";
import { postLimits } from "../social/moderation";

export type Member = { id: number; displayName: string; handle: string | null; role: string; verified: boolean; banned: boolean; mutedUntil: string | null; ageDays: number };

export async function member(): Promise<Member | null> {
  const u = await currentUser(); if (!u) return null;
  const r = (await db.query("SELECT handle,role,verified,banned_at,muted_until,extract(epoch FROM now()-created_at)/86400 AS age FROM users WHERE id=$1", [u.id])).rows[0];
  return { id: u.id, displayName: u.displayName, handle: r.handle, role: r.role, verified: r.verified, banned: !!r.banned_at, mutedUntil: r.muted_until && new Date(r.muted_until) > new Date() ? r.muted_until : null, ageDays: Number(r.age) };
}
export const isMod = (m: Member | null) => !!m && !m.banned && (m.role === "mod" || m.role === "admin");

/** Why this member may not post right now, or null. */
export async function postBlock(m: Member, what: "idea" | "comment" | "listing"): Promise<string | null> {
  if (m.banned) return "حساب شما از انتشار محتوا منع شده است";
  if (m.mutedUntil) return `امکان انتشار تا ${new Date(m.mutedUntil).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })} بسته است`;
  if (!m.handle) return "اول در پروفایل یک شناسه‌ی عمومی انتخاب کنید";
  const lim = postLimits(m.ageDays);
  if (what === "idea") {
    const n = Number((await db.query("SELECT count(*) FROM ideas WHERE user_id=$1 AND created_at > now() - interval '1 day'", [m.id])).rows[0].count);
    if (n >= lim.ideasPerDay) return `حداکثر ${lim.ideasPerDay} تحلیل در روز${m.ageDays < 7 ? " (برای حساب‌های تازه)" : ""}`;
  } else if (what === "comment") {
    const n = Number((await db.query("SELECT count(*) FROM comments WHERE user_id=$1 AND created_at > now() - interval '1 hour'", [m.id])).rows[0].count);
    if (n >= lim.commentsPerHour) return "نظرها پشت سر هم زیاد است؛ کمی بعد دوباره بنویسید";
  } else {
    const n = Number((await db.query("SELECT count(*) FROM listings WHERE user_id=$1 AND created_at > now() - interval '1 day'", [m.id])).rows[0].count);
    if (n >= lim.listingsPerDay) return "انتشار اسکریپت امروز به سقف رسیده است";
  }
  return null;
}

export async function notify(userId: number, message: string, link: string) {
  await db.query("INSERT INTO alert_events(user_id,message,link) VALUES($1,$2,$3)", [userId, message.slice(0, 300), link]).catch(() => 0);
}
export async function autoReport(kind: string, ref: string | number, reason: string, note: string, priority = 2) {
  await db.query("INSERT INTO reports(reporter_id,kind,ref,reason,note,priority) VALUES(NULL,$1,$2,$3,$4,$5)", [kind, String(ref), reason, note.slice(0, 500), priority]);
}
export async function modLog(actor: number | null, action: string, kind: string, ref: string | number, note = "") {
  await db.query("INSERT INTO mod_log(actor_id,action,kind,ref,note) VALUES($1,$2,$3,$4,$5)", [actor, action, kind, String(ref), note.slice(0, 500)]);
}
/** Ids the viewer has blocked (their content is hidden from the viewer). */
export async function blockedBy(userId: number | undefined): Promise<number[]> {
  if (!userId) return [];
  return (await db.query("SELECT blocked_id FROM blocks WHERE user_id=$1", [userId])).rows.map((r) => Number(r.blocked_id));
}
