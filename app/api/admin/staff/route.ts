// Staff and roles: who can enter the panel, what each role may open, and custom roles. Admin only (the `staff` area is never delegated).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog, roles, AREAS, ROLES } from "@/lib/server/admin";
import { getRaw, putSetting } from "@/lib/server/settings";
import { ADMIN_ONLY, cleanRole, leavesNoAdmin, MAX_ROLES } from "@/lib/admin/roles";

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
const ALL = Object.keys(AREAS);

export async function GET(req: NextRequest) {
  const s = await staff(req, "staff"); if (isErr(s)) return s;
  const [map, people, counts] = await Promise.all([
    roles(),
    db.query(`SELECT id, email, display_name, role, banned_at IS NOT NULL AS banned, totp_enabled_at IS NOT NULL AS totp, (SELECT max(last_seen) FROM sessions WHERE user_id=users.id) AS last_seen
      FROM users WHERE role <> 'user' AND deleted_at IS NULL ORDER BY role, id LIMIT 500`).then((r) => r.rows),
    db.query("SELECT role, count(*)::int n FROM users WHERE role <> 'user' AND deleted_at IS NULL GROUP BY role").then((r) => r.rows),
  ]);
  return NextResponse.json({ roles: map, areas: AREAS, adminOnly: ADMIN_ONLY, me: s.id, max: MAX_ROLES, defaults: Object.keys(ROLES),
    staff: people.map((p) => ({ ...p, id: Number(p.id) })), counts: Object.fromEntries(counts.map((c) => [c.role, c.n])) });
}

const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("saveRole"), id: z.string().max(20), fa: z.string().max(40), areas: z.array(z.string().max(30)).max(40) }),
  z.object({ act: z.literal("deleteRole"), id: z.string().max(20) }),
  z.object({ act: z.literal("setRole"), userId: z.number().int().positive(), role: z.string().max(20) }),
  z.object({ act: z.literal("add"), email: z.string().trim().toLowerCase().email().max(200), role: z.string().max(20) }),
]);
type Stored = Record<string, { fa: string; areas: string[] }>;

export async function POST(req: NextRequest) {
  const s = await staff(req, "staff"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return no("ورودی نامعتبر");
  const d = p.data; const map = await roles();
  if (d.act === "saveRole") {
    const clean = cleanRole(d.id, d.fa, d.areas, ALL); if (typeof clean === "string") return no(clean);
    if (!map[d.id] && Object.keys(map).length >= MAX_ROLES) return no(`بیش از ${MAX_ROLES} نقش نمی‌شود ساخت`);
    if (Object.entries(map).some(([id, r]) => id !== d.id && r.fa === clean.fa)) return no("نقش دیگری همین نام را دارد");
    const stored = { ...(await getRaw<Stored>("roles", {})), [d.id]: clean };
    await putSetting("roles", stored, s.id, s.ip); // putSetting writes the before/after to admin_log
    return NextResponse.json({ ok: true });
  }
  if (d.act === "deleteRole") {
    const r = map[d.id]; if (!r || r.locked) return no("این نقش قابل حذف نیست");
    // A built-in role is reset to its default; a custom one is removed, but only once nobody holds it.
    if (!r.builtin) { const n = (await db.query("SELECT count(*)::int n FROM users WHERE role=$1 AND deleted_at IS NULL", [d.id])).rows[0].n; if (n) return no(`${n} نفر این نقش را دارند؛ اول نقش آن‌ها را عوض کنید`); }
    const stored = { ...(await getRaw<Stored>("roles", {})) }; delete stored[d.id];
    await putSetting("roles", stored, s.id, s.ip);
    return NextResponse.json({ ok: true });
  }
  // setRole / add: both change one user's role.
  const u = d.act === "add" ? (await db.query("SELECT id, role, email_verified_at FROM users WHERE lower(email)=$1 AND deleted_at IS NULL", [d.email])).rows[0]
    : (await db.query("SELECT id, role FROM users WHERE id=$1 AND deleted_at IS NULL", [d.userId])).rows[0];
  if (!u) return no(d.act === "add" ? "کاربری با این ایمیل پیدا نشد؛ اول باید در سایت ثبت‌نام کند" : "پیدا نشد", 404);
  // sign-up does not prove who owns an address, so an address alone must not hand out access
  if (d.act === "add" && !u.email_verified_at) return no("این حساب ایمیلش را تأیید نکرده است؛ صاحبش باید اول در صفحه‌ی «حساب کاربری» تأیید کند");
  const id = Number(u.id);
  if (!map[d.role]) return no("نقش ناشناخته");
  if (id === s.id) return no("نقش خودتان را از این‌جا نمی‌توانید عوض کنید");
  if (u.role === d.role) return NextResponse.json({ ok: true });
  const admins = (await db.query("SELECT count(*)::int n FROM users WHERE role='admin' AND deleted_at IS NULL AND banned_at IS NULL")).rows[0].n;
  if (leavesNoAdmin(u.role, d.role, admins)) return no("این تنها مدیر کل است");
  await db.query("UPDATE users SET role=$2 WHERE id=$1", [id, d.role]);
  await adminLog(s, "user.role", `user:${id}`, { role: u.role }, { role: d.role });
  return NextResponse.json({ ok: true });
}
