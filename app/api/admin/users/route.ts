// Users: search, detail, and admin actions (role, ban, grant plan, sign out, reset 2FA, verify).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog, csv, roles } from "@/lib/server/admin";
import { leavesNoAdmin, mayManage } from "@/lib/admin/roles";
import { userPlan } from "@/lib/billing/server";
import { planById } from "@/lib/billing/catalog";
import { notify } from "@/lib/server/social";

export async function GET(req: NextRequest) {
  const s = await staff(req, "users"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams; const id = Number(sp.get("id"));
  if (id) {
    const u = (await db.query(`SELECT id,email,display_name,handle,role,verified,banned_at,muted_until,phone,phone_verified_at,totp_enabled_at IS NOT NULL AS totp,
      created_at,deleted_at,ref_code,referred_by,(SELECT max(last_seen) FROM sessions WHERE user_id=users.id) AS last_seen FROM users WHERE id=$1`, [id])).rows[0];
    if (!u) return NextResponse.json({ error: "پیدا نشد" }, { status: 404 });
    const [plan, pays, sessions, events, tickets, counts, notes] = await Promise.all([
      userPlan(id),
      db.query("SELECT id,plan,months,amount_rial,list_rial,discount_code,status,ref_id,created_at,paid_at FROM payments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [id]).then((r) => r.rows),
      db.query("SELECT id,ip,user_agent,last_seen,created_at FROM sessions WHERE user_id=$1 AND expires_at>now() ORDER BY last_seen DESC", [id]).then((r) => r.rows),
      db.query("SELECT kind,ip,detail,created_at FROM account_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 40", [id]).then((r) => r.rows),
      db.query("SELECT id,subject,status,updated_at FROM tickets WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 20", [id]).then((r) => r.rows),
      db.query(`SELECT (SELECT count(*) FROM alerts WHERE user_id=$1)::int alerts, (SELECT count(*) FROM ideas WHERE user_id=$1)::int ideas,
        (SELECT count(*) FROM scripts WHERE user_id=$1)::int scripts, (SELECT count(*) FROM portfolios WHERE user_id=$1)::int portfolios,
        (SELECT count(*) FROM trade_connections WHERE user_id=$1)::int connections, (SELECT count(*) FROM users WHERE referred_by=$1)::int referred`, [id]).then((r) => r.rows[0]).catch(() => ({})),
      db.query("SELECT l.action, l.after, l.created_at, a.display_name AS by FROM admin_log l LEFT JOIN users a ON a.id=l.admin_id WHERE l.target=$1 ORDER BY l.id DESC LIMIT 30", [`user:${id}`]).then((r) => r.rows),
    ]);
    return NextResponse.json({ user: { ...u, id: Number(u.id) }, plan, payments: pays, sessions, events, tickets, counts, history: notes });
  }
  const qs = (sp.get("q") ?? "").trim().slice(0, 80); const page = Math.max(0, Number(sp.get("page")) || 0); const filter = sp.get("filter") ?? "";
  const where = ["deleted_at IS NULL"]; const args: unknown[] = [];
  if (qs) { args.push(`%${qs.toLowerCase()}%`); where.push(`(lower(email) LIKE $${args.length} OR lower(display_name) LIKE $${args.length} OR lower(coalesce(handle,'')) LIKE $${args.length} OR coalesce(phone,'') LIKE $${args.length} OR id::text = '${/^\d+$/.test(qs) ? qs : "0"}')`); }
  if (filter === "paid") where.push("EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id=users.id AND s.expires_at>now())");
  if (filter === "banned") where.push("banned_at IS NOT NULL");
  if (filter === "staff") where.push("role <> 'user'");
  if (filter === "new") where.push("created_at > now()-interval '7 days'");
  const sql = `SELECT id,email,display_name,handle,role,banned_at IS NOT NULL AS banned,totp_enabled_at IS NOT NULL AS totp,created_at,
    (SELECT plan FROM subscriptions s WHERE s.user_id=users.id AND s.expires_at>now()) AS plan, (SELECT max(last_seen) FROM sessions WHERE user_id=users.id) AS last_seen
    FROM users WHERE ${where.join(" AND ")} ORDER BY id DESC`;
  if (sp.get("format") === "csv") return csv("namagar-users", (await db.query(sql + " LIMIT 50000", args)).rows);
  const [rows, total] = await Promise.all([db.query(sql + ` LIMIT 50 OFFSET ${page * 50}`, args).then((r) => r.rows), db.query(`SELECT count(*)::int n FROM users WHERE ${where.join(" AND ")}`, args).then((r) => r.rows[0].n)]);
  return NextResponse.json({ rows: rows.map((r) => ({ ...r, id: Number(r.id) })), total, roles: Object.fromEntries(Object.entries(await roles()).map(([k, v]) => [k, v.fa])), canRole: s.areas.includes("staff") });
}

const A = z.discriminatedUnion("act", [
  z.object({ act: z.literal("role"), role: z.string().max(20) }),
  z.object({ act: z.literal("ban"), reason: z.string().max(300).default("") }),
  z.object({ act: z.literal("unban") }),
  z.object({ act: z.literal("grant"), plan: z.string().max(30), days: z.number().int().min(1).max(3650), reason: z.string().max(300).default("") }),
  z.object({ act: z.literal("revokePlan") }),
  z.object({ act: z.literal("signout") }),
  z.object({ act: z.literal("reset2fa") }),
  z.object({ act: z.literal("verify"), on: z.boolean() }),
  z.object({ act: z.literal("note"), text: z.string().min(1).max(1000) }),
  z.object({ act: z.literal("message"), text: z.string().min(1).max(300) }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "usersWrite"); if (isErr(s)) return s;
  const id = Number(req.nextUrl.searchParams.get("id")); if (!id) return NextResponse.json({ error: "id" }, { status: 400 });
  const p = A.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر" }, { status: 400 });
  const d = p.data; const target = `user:${id}`;
  const u = (await db.query("SELECT id, role, banned_at FROM users WHERE id=$1 AND deleted_at IS NULL", [id])).rows[0]; if (!u) return NextResponse.json({ error: "پیدا نشد" }, { status: 404 });
  if (id === s.id && (d.act === "role" || d.act === "ban")) return NextResponse.json({ error: "روی حساب خودتان این کار ممکن نیست" }, { status: 400 });
  if (d.act !== "note" && d.act !== "message" && !mayManage(s.role, u.role)) return NextResponse.json({ error: "این حساب از کارکنان است؛ فقط مدیر کل می‌تواند تغییرش دهد" }, { status: 403 });
  switch (d.act) {
    case "role": {
      // Handing out roles is handing out access: only whoever may edit roles (the `staff` area, admin only) can do it.
      if (!s.areas.includes("staff")) return NextResponse.json({ error: "تغییر نقش فقط با مدیر کل است" }, { status: 403 });
      if (!(await roles())[d.role]) return NextResponse.json({ error: "نقش ناشناخته" }, { status: 400 });
      const admins = (await db.query("SELECT count(*)::int n FROM users WHERE role='admin' AND deleted_at IS NULL AND banned_at IS NULL")).rows[0].n;
      if (leavesNoAdmin(u.role, d.role, admins)) return NextResponse.json({ error: "این تنها مدیر کل است" }, { status: 400 });
      await db.query("UPDATE users SET role=$2 WHERE id=$1", [id, d.role]); await adminLog(s, "user.role", target, { role: u.role }, { role: d.role }); break;
    }
    case "ban": await db.query("UPDATE users SET banned_at=now() WHERE id=$1", [id]); await db.query("DELETE FROM sessions WHERE user_id=$1", [id]); await adminLog(s, "user.ban", target, null, { reason: d.reason }); break;
    case "unban": await db.query("UPDATE users SET banned_at=NULL WHERE id=$1", [id]); await adminLog(s, "user.unban", target, null, null); break;
    case "grant": {
      const pl = await planById(d.plan); if (!pl) return NextResponse.json({ error: "پلن پیدا نشد" }, { status: 400 });
      const before = (await db.query("SELECT plan, expires_at FROM subscriptions WHERE user_id=$1", [id])).rows[0] ?? null;
      await db.query(`INSERT INTO subscriptions(user_id,plan,expires_at) VALUES($1,$2,now()+make_interval(days=>$3)) ON CONFLICT (user_id) DO UPDATE SET plan=EXCLUDED.plan,
        expires_at=CASE WHEN subscriptions.plan=EXCLUDED.plan AND subscriptions.expires_at>now() THEN subscriptions.expires_at+make_interval(days=>$3) ELSE EXCLUDED.expires_at END`, [id, d.plan, d.days]);
      await adminLog(s, "user.grant", target, before, { plan: d.plan, days: d.days, reason: d.reason });
      await notify(id, `${d.days} روز اشتراک ${pl.fa} به حساب شما اضافه شد`, "/account").catch(() => {}); break;
    }
    case "revokePlan": { const before = (await db.query("DELETE FROM subscriptions WHERE user_id=$1 RETURNING plan, expires_at", [id])).rows[0]; await adminLog(s, "user.revokePlan", target, before ?? null, null); break; }
    case "signout": await db.query("DELETE FROM sessions WHERE user_id=$1", [id]); await adminLog(s, "user.signout", target, null, null); break;
    case "reset2fa": await db.query("UPDATE users SET totp_secret=NULL, totp_enabled_at=NULL, totp_last_step=NULL WHERE id=$1", [id]); await db.query("DELETE FROM totp_backup_codes WHERE user_id=$1", [id]);
      await db.query("DELETE FROM sessions WHERE user_id=$1", [id]); await adminLog(s, "user.reset2fa", target, null, null); break;
    case "verify": await db.query("UPDATE users SET verified=$2 WHERE id=$1", [id, d.on]); await adminLog(s, "user.verify", target, null, { verified: d.on }); break;
    case "note": await adminLog(s, "user.note", target, null, { text: d.text }); break;
    case "message": await notify(id, d.text, "/support"); await adminLog(s, "user.message", target, null, { text: d.text }); break;
  }
  return NextResponse.json({ ok: true });
}
