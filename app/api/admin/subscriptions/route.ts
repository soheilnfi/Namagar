// Subscriptions and organisations: who has which plan until when, and the admin changes to them (extend, change plan, set an expiry, cancel, seats).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog, csv } from "@/lib/server/admin";
import { getPlans, planById } from "@/lib/billing/catalog";
import { notify } from "@/lib/server/social";
import { endOfTehranDay, subSource, subStatus } from "@/lib/admin/subs";

const PAGE = 50;
// admin_log actions that set or extend a personal subscription ("user.grant" is the gift on the user page)
const SUB_ACTIONS = ["user.grant", "sub.extend", "sub.plan", "sub.expiry"];
const SRC_FA = { payment: "پرداخت", grant: "هدیه‌ی مدیر", admin: "تغییر مدیر", referral: "پاداش معرفی" } as const;
const err = (error: string, status = 400) => NextResponse.json({ error }, { status });
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d == null ? null : String(d));

export async function GET(req: NextRequest) {
  const s = await staff(req, "subscriptions"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams; const plans = await getPlans(); const paidPlans = plans.filter((p) => p.monthlyToman).map((p) => p.id);
  const qs = (sp.get("q") ?? "").trim().slice(0, 80).toLowerCase();

  const orgId = Number(sp.get("org"));
  if (orgId) {
    const o = (await db.query(`SELECT o.id, o.name, o.seats, o.plan, o.expires_at, o.created_at, o.owner_id, u.display_name AS owner_name, u.email AS owner_email
      FROM orgs o JOIN users u ON u.id=o.owner_id WHERE o.id=$1`, [orgId])).rows[0];
    if (!o) return err("پیدا نشد", 404);
    const [members, payments, history] = await Promise.all([
      db.query(`SELECT m.email, m.role, m.accepted_at, m.created_at, m.user_id, u.display_name, (SELECT max(last_seen) FROM sessions WHERE user_id=m.user_id) AS last_seen
        FROM org_members m LEFT JOIN users u ON u.id=m.user_id WHERE m.org_id=$1 ORDER BY (m.role='owner') DESC, m.accepted_at NULLS LAST, m.email`, [orgId]).then((r) => r.rows),
      db.query("SELECT id, plan, months, amount_rial, status, created_at, paid_at FROM payments WHERE org_id=$1 ORDER BY created_at DESC LIMIT 30", [orgId]).then((r) => r.rows),
      db.query("SELECT l.action, l.before, l.after, l.created_at, a.display_name AS by FROM admin_log l LEFT JOIN users a ON a.id=l.admin_id WHERE l.target=$1 ORDER BY l.id DESC LIMIT 30", [`org:${orgId}`]).then((r) => r.rows),
    ]);
    return NextResponse.json({ org: { ...o, id: Number(o.id), owner_id: Number(o.owner_id) }, members: members.map((m) => ({ ...m, user_id: m.user_id == null ? null : Number(m.user_id) })), payments, history, paidPlans });
  }

  if (sp.get("view") === "orgs") {
    const args: unknown[] = []; let where = "true";
    if (qs) { args.push(`%${qs}%`); where = `(lower(o.name) LIKE $1 OR lower(u.email) LIKE $1 OR lower(u.display_name) LIKE $1 OR o.id::text = '${/^\d+$/.test(qs) ? qs : "0"}')`; }
    // "used" counts invitations too: that is what the invite form on the account page checks against the seat limit
    const rows = (await db.query(`SELECT o.id, o.name, o.seats, o.plan, o.expires_at, o.created_at, o.owner_id, u.display_name AS owner_name, u.email AS owner_email,
      (SELECT count(*) FROM org_members m WHERE m.org_id=o.id)::int AS used, (SELECT count(*) FROM org_members m WHERE m.org_id=o.id AND m.accepted_at IS NOT NULL)::int AS accepted
      FROM orgs o JOIN users u ON u.id=o.owner_id WHERE ${where} ORDER BY (o.plan IS NOT NULL AND o.expires_at > now()) DESC, o.id DESC LIMIT 300`, args)).rows;
    const out = rows.map((r) => ({ ...r, id: Number(r.id), owner_id: Number(r.owner_id), active: !!r.plan && !!r.expires_at && new Date(r.expires_at) > new Date() }));
    if (sp.get("format") === "csv") return csv("namagar-orgs", out.map((r) => ({ id: r.id, name: r.name, owner: r.owner_email, plan: r.plan ?? "", expires_at: r.expires_at, seats: r.seats, invited: r.used, accepted: r.accepted, created_at: r.created_at })));
    return NextResponse.json({ rows: out, paidPlans });
  }

  const filter = sp.get("filter") ?? ""; const plan = (sp.get("plan") ?? "").slice(0, 30); const page = Math.max(0, Number(sp.get("page")) || 0);
  const where = ["u.deleted_at IS NULL"]; const args: unknown[] = [];
  if (qs) { args.push(`%${qs}%`); where.push(`(lower(u.email) LIKE $${args.length} OR lower(u.display_name) LIKE $${args.length} OR lower(coalesce(u.handle,'')) LIKE $${args.length} OR u.id::text = '${/^\d+$/.test(qs) ? qs : "0"}')`); }
  if (plan) { args.push(plan); where.push(`s.plan = $${args.length}`); }
  if (filter === "active") where.push("s.expires_at > now()");
  if (filter === "expiring") where.push("s.expires_at > now() AND s.expires_at <= now() + interval '7 days'");
  if (filter === "expired") where.push("s.expires_at <= now()");
  // running subscriptions: the one that ends first on top; ended ones: the most recent first
  const order = filter === "expired" ? "s.expires_at DESC" : "(s.expires_at > now()) DESC, CASE WHEN s.expires_at > now() THEN s.expires_at END ASC, s.expires_at DESC";
  const base = "FROM subscriptions s JOIN users u ON u.id=s.user_id"; const cond = where.join(" AND ");
  const k = args.length + 1;
  const sql = `SELECT s.user_id, u.email, u.display_name, u.handle, u.banned_at IS NOT NULL AS banned, s.plan, s.expires_at, s.updated_at,
      p.paid_at AS pay_at, p.plan AS pay_plan, g.created_at AS adm_at, g.action AS adm_action, g.plan AS adm_plan, r.at AS ref_at
    ${base}
    LEFT JOIN LATERAL (SELECT paid_at, plan FROM payments WHERE user_id=s.user_id AND status='paid' AND org_id IS NULL AND paid_at IS NOT NULL ORDER BY paid_at DESC LIMIT 1) p ON true
    LEFT JOIN LATERAL (SELECT created_at, action, after->>'plan' AS plan FROM admin_log WHERE target='user:'||s.user_id AND action = ANY($${k}) ORDER BY id DESC LIMIT 1) g ON true
    LEFT JOIN LATERAL (SELECT max(created_at) AS at FROM referral_rewards WHERE referrer_id=s.user_id) r ON true
    WHERE ${cond} ORDER BY ${order}`;
  const shape = (r: Record<string, unknown>) => {
    const src = subSource(String(r.plan), [{ kind: "payment", at: r.pay_at as Date | null, plan: r.pay_plan as string | null },
      { kind: r.adm_action === "user.grant" ? "grant" : "admin", at: r.adm_at as Date | null, plan: r.adm_plan as string | null }, { kind: "referral", at: r.ref_at as Date | null }]);
    return { user_id: Number(r.user_id), email: r.email, display_name: r.display_name, handle: r.handle, banned: r.banned, plan: r.plan, expires_at: iso(r.expires_at), updated_at: iso(r.updated_at),
      status: subStatus(r.expires_at as Date), source: src ? { kind: src.kind, at: src.at.toISOString() } : null };
  };
  if (sp.get("format") === "csv") {
    const rows = (await db.query(sql + " LIMIT 50000", [...args, SUB_ACTIONS])).rows.map(shape);
    return csv("namagar-subscriptions", rows.map((r) => ({ user_id: r.user_id, email: r.email, name: r.display_name, plan: r.plan, status: r.status, expires_at: r.expires_at, last_change: r.source ? SRC_FA[r.source.kind] : "", last_change_at: r.source?.at ?? "" })));
  }
  const [rows, total, stats] = await Promise.all([
    db.query(sql + ` LIMIT ${PAGE} OFFSET ${page * PAGE}`, [...args, SUB_ACTIONS]).then((r) => r.rows.map(shape)),
    db.query(`SELECT count(*)::int n ${base} WHERE ${cond}`, args).then((r) => r.rows[0].n),
    db.query(`SELECT count(*) FILTER (WHERE s.expires_at > now())::int AS active,
        count(*) FILTER (WHERE s.expires_at > now() AND s.expires_at <= now() + interval '7 days')::int AS expiring,
        count(*) FILTER (WHERE s.expires_at <= now() AND s.expires_at > now() - interval '30 days')::int AS expired30,
        (SELECT count(*) FROM users WHERE deleted_at IS NULL)::int AS users,
        (SELECT count(DISTINCT m.user_id) FROM org_members m JOIN orgs o ON o.id=m.org_id JOIN users mu ON mu.id=m.user_id AND mu.deleted_at IS NULL
          WHERE m.accepted_at IS NOT NULL AND o.plan IS NOT NULL AND o.expires_at > now()
            AND NOT EXISTS (SELECT 1 FROM subscriptions x WHERE x.user_id=m.user_id AND x.expires_at > now()))::int AS org_only
      FROM subscriptions s JOIN users u ON u.id=s.user_id WHERE u.deleted_at IS NULL`).then((r) => r.rows[0]),
  ]);
  return NextResponse.json({ rows, total, stats, paidPlans, sourceFa: SRC_FA });
}

const reason = z.string().max(300).default("");
const Days = z.number().int().min(1).max(3650); const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const U = z.discriminatedUnion("act", [
  z.object({ act: z.literal("extend"), days: Days, reason }),
  z.object({ act: z.literal("plan"), plan: z.string().min(1).max(30), reason }),
  z.object({ act: z.literal("expiry"), at: Day, reason }),
  z.object({ act: z.literal("cancel"), reason }),
]);
const O = z.discriminatedUnion("act", [
  z.object({ act: z.literal("seats"), seats: z.number().int().min(1).max(5000), reason }),
  z.object({ act: z.literal("extend"), days: Days, reason }),
  z.object({ act: z.literal("plan"), plan: z.string().min(1).max(30), reason }),
  z.object({ act: z.literal("expiry"), at: Day, reason }),
  z.object({ act: z.literal("cancel"), reason }),
]);
/** A plan someone can be subscribed to: it exists and has a price (the free tier is what you get without a subscription). */
async function paidPlan(id: string) { const p = await planById(id); return p && p.monthlyToman ? p : null; }
/** An admin-picked day, as the end of that day in Tehran; nothing absurdly far away. */
function expiryOf(day: string) { const d = endOfTehranDay(day); return d && d.getFullYear() >= 2020 && d.getTime() < Date.now() + 3660 * 86_400_000 ? d : null; }

export async function POST(req: NextRequest) {
  const s = await staff(req, "subscriptions"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams; const body = await req.json().catch(() => null);

  const orgId = Number(sp.get("org"));
  if (orgId) {
    const p = O.safeParse(body); if (!p.success) return err("ورودی نامعتبر");
    const d = p.data; const target = `org:${orgId}`;
    const o = (await db.query("SELECT id, name, owner_id, seats, plan, expires_at FROM orgs WHERE id=$1", [orgId])).rows[0]; if (!o) return err("پیدا نشد", 404);
    const before = { seats: o.seats, plan: o.plan, expires_at: iso(o.expires_at) }; const owner = Number(o.owner_id);
    const done = async (action: string, row: { seats: number; plan: string | null; expires_at: Date | null }, extra: Record<string, unknown> = {}) => {
      await adminLog(s, action, target, before, { seats: row.seats, plan: row.plan, expires_at: iso(row.expires_at), ...extra, reason: d.reason }); return NextResponse.json({ ok: true });
    };
    const ret = "RETURNING seats, plan, expires_at";
    switch (d.act) {
      case "seats": {
        const used = (await db.query("SELECT count(*)::int n FROM org_members WHERE org_id=$1", [orgId])).rows[0].n;
        if (d.seats < used) return err(`این سازمان ${new Intl.NumberFormat("fa-IR").format(used)} عضو و دعوت‌نامه دارد؛ ظرفیت کمتر از آن نمی‌شود`);
        return done("org.seats", (await db.query(`UPDATE orgs SET seats=$2 WHERE id=$1 ${ret}`, [orgId, d.seats])).rows[0]);
      }
      case "plan": {
        const pl = await paidPlan(d.plan); if (!pl) return err("پلن پیدا نشد یا رایگان است");
        const row = (await db.query(`UPDATE orgs SET plan=$2 WHERE id=$1 ${ret}`, [orgId, d.plan])).rows[0];
        if (row.expires_at && new Date(row.expires_at) > new Date()) await notify(owner, `پلن سازمان «${o.name}» به ${pl.fa} تغییر کرد`, "/account").catch(() => {});
        return done("org.plan", row);
      }
      case "extend": {
        const pl = o.plan ? await planById(o.plan) : null; if (!pl) return err("اول پلن سازمان را تعیین کنید");
        // a plan that has run out starts again from now, a running one gets the days on top
        const row = (await db.query(`UPDATE orgs SET expires_at = GREATEST(coalesce(expires_at, now()), now()) + make_interval(days => $2) WHERE id=$1 ${ret}`, [orgId, d.days])).rows[0];
        await notify(owner, `${d.days} روز به اشتراک ${pl.fa} سازمان «${o.name}» اضافه شد`, "/account").catch(() => {});
        return done("org.extend", row, { days: d.days });
      }
      case "expiry": {
        if (!o.plan) return err("اول پلن سازمان را تعیین کنید");
        const at = expiryOf(d.at); if (!at) return err("تاریخ نامعتبر است");
        return done("org.expiry", (await db.query(`UPDATE orgs SET expires_at=$2 WHERE id=$1 ${ret}`, [orgId, at])).rows[0]);
      }
      case "cancel": // the organisation and its members stay; only the plan goes, as before the first purchase
        return done("org.cancel", (await db.query(`UPDATE orgs SET plan=NULL, expires_at=NULL WHERE id=$1 ${ret}`, [orgId])).rows[0]);
    }
  }

  const id = Number(sp.get("user")); if (!id) return err("user");
  const p = U.safeParse(body); if (!p.success) return err("ورودی نامعتبر");
  const d = p.data; const target = `user:${id}`;
  const u = (await db.query("SELECT id FROM users WHERE id=$1 AND deleted_at IS NULL", [id])).rows[0]; if (!u) return err("پیدا نشد", 404);
  const cur = (await db.query("SELECT plan, expires_at FROM subscriptions WHERE user_id=$1", [id])).rows[0];
  if (!cur) return err("این کاربر اشتراکی ندارد؛ از صفحه‌ی کاربر «هدیه‌ی اشتراک» بدهید", 404);
  const before = { plan: cur.plan, expires_at: iso(cur.expires_at) }; const ret = "RETURNING plan, expires_at";
  const done = async (action: string, row: { plan: string; expires_at: Date } | null, extra: Record<string, unknown> = {}) => {
    await adminLog(s, action, target, before, row ? { plan: row.plan, expires_at: iso(row.expires_at), ...extra, reason: d.reason } : { reason: d.reason }); return NextResponse.json({ ok: true });
  };
  switch (d.act) {
    case "extend": { // same rule as the gift on the user page: days on top of a running subscription, from now for one that has ended
      const row = (await db.query(`UPDATE subscriptions SET expires_at = GREATEST(expires_at, now()) + make_interval(days => $2), updated_at=now() WHERE user_id=$1 ${ret}`, [id, d.days])).rows[0];
      const pl = await planById(row.plan);
      await notify(id, `${d.days} روز اشتراک ${pl?.fa ?? row.plan} به حساب شما اضافه شد`, "/account").catch(() => {});
      return done("sub.extend", row, { days: d.days });
    }
    case "plan": {
      const pl = await paidPlan(d.plan); if (!pl) return err("پلن پیدا نشد یا رایگان است");
      if (d.plan === cur.plan) return err("همین پلن را دارد");
      const row = (await db.query(`UPDATE subscriptions SET plan=$2, updated_at=now() WHERE user_id=$1 ${ret}`, [id, d.plan])).rows[0];
      if (new Date(row.expires_at) > new Date()) await notify(id, `پلن اشتراک شما به ${pl.fa} تغییر کرد`, "/account").catch(() => {});
      return done("sub.plan", row);
    }
    case "expiry": {
      const at = expiryOf(d.at); if (!at) return err("تاریخ نامعتبر است");
      return done("sub.expiry", (await db.query(`UPDATE subscriptions SET expires_at=$2, updated_at=now() WHERE user_id=$1 ${ret}`, [id, at])).rows[0]);
    }
    case "cancel": // like "لغو اشتراک" on the user page: the row goes, the admin log keeps what it was
      await db.query("DELETE FROM subscriptions WHERE user_id=$1", [id]); return done("sub.cancel", null);
  }
}
