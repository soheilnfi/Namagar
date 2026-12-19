// Business dashboard: users, subscriptions, revenue, conversion and churn (spec §19).
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { staff, isErr } from "@/lib/server/admin";
import { getPlans } from "@/lib/billing/catalog";

export async function GET(req: NextRequest) {
  const s = await staff(req, "dashboard"); if (isErr(s)) return s;
  const q = (sql: string, a: unknown[] = []) => db.query(sql, a).then((r) => r.rows);
  const [users, active, subs, rev, mrr, churn, signups, revenue, byPlan, pending, support, reports, refs, discounts] = await Promise.all([
    q(`SELECT count(*)::int total, count(*) FILTER (WHERE created_at > now()-interval '1 day')::int d1, count(*) FILTER (WHERE created_at > now()-interval '7 days')::int d7,
        count(*) FILTER (WHERE created_at > now()-interval '30 days')::int d30, count(*) FILTER (WHERE totp_enabled_at IS NOT NULL)::int totp, count(*) FILTER (WHERE phone_verified_at IS NOT NULL)::int phone
        FROM users WHERE deleted_at IS NULL`),
    q(`SELECT count(DISTINCT user_id) FILTER (WHERE last_seen > now()-interval '1 day')::int dau, count(DISTINCT user_id) FILTER (WHERE last_seen > now()-interval '7 days')::int wau,
        count(DISTINCT user_id) FILTER (WHERE last_seen > now()-interval '30 days')::int mau FROM sessions`),
    q(`SELECT count(*)::int n FROM subscriptions WHERE expires_at > now()`),
    q(`SELECT coalesce(sum(amount_rial) FILTER (WHERE paid_at > date_trunc('day', now())),0)::bigint AS today, coalesce(sum(amount_rial) FILTER (WHERE paid_at > now()-interval '7 days'),0)::bigint AS d7,
        coalesce(sum(amount_rial) FILTER (WHERE paid_at > now()-interval '30 days'),0)::bigint AS d30, coalesce(sum(amount_rial) FILTER (WHERE paid_at > date_trunc('month', now())),0)::bigint AS month,
        coalesce(sum(amount_rial),0)::bigint AS total, count(DISTINCT user_id)::int payers FROM payments WHERE status='paid'`),
    // monthly recurring revenue: each paid period spread over its months, counting only periods still running
    q(`SELECT coalesce(sum(amount_rial / months),0)::bigint v FROM payments WHERE status='paid' AND paid_at + make_interval(days => months*30) > now()`),
    q(`SELECT count(*)::int n FROM subscriptions s WHERE s.expires_at BETWEEN now()-interval '30 days' AND now()`),
    q(`SELECT to_char(d,'YYYY-MM-DD') AS day, (SELECT count(*) FROM users u WHERE u.created_at::date = d)::int AS n FROM generate_series(current_date-29, current_date, '1 day') d ORDER BY d`),
    q(`SELECT to_char(d,'YYYY-MM-DD') AS day, (SELECT coalesce(sum(amount_rial),0) FROM payments p WHERE p.status='paid' AND p.paid_at::date = d)::bigint AS n FROM generate_series(current_date-29, current_date, '1 day') d ORDER BY d`),
    q(`SELECT plan, count(*)::int n FROM subscriptions WHERE expires_at > now() GROUP BY plan`),
    q(`SELECT count(*)::int n FROM payments WHERE status='pending' AND created_at > now()-interval '1 day'`),
    q(`SELECT count(*) FILTER (WHERE status='open')::int open, count(*) FILTER (WHERE status='answered')::int answered,
        coalesce(avg(rating) FILTER (WHERE rating IS NOT NULL),0)::float rating FROM tickets`),
    q(`SELECT count(*)::int n FROM reports WHERE status='open'`).catch(() => [{ n: 0 }]),
    q(`SELECT count(*)::int n, coalesce(sum(days),0)::int days FROM referral_rewards`),
    q(`SELECT coalesce(sum(list_rial - amount_rial),0)::bigint given, count(*)::int n FROM payments WHERE status='paid' AND discount_code IS NOT NULL`),
  ]);
  const plans = await getPlans(); const r = rev[0]; const u = users[0];
  return NextResponse.json({
    users: { ...u, ...active[0] }, subs: subs[0].n, payers: r.payers, conversion: u.total ? r.payers / u.total : 0,
    revenue: { today: Number(r.today) / 10, d7: Number(r.d7) / 10, d30: Number(r.d30) / 10, month: Number(r.month) / 10, total: Number(r.total) / 10, mrr: Number(mrr[0].v) / 10, arpu: r.payers ? Number(r.total) / 10 / r.payers : 0 },
    churn30: churn[0].n, pendingPayments: pending[0].n, tickets: support[0], reports: reports[0].n, referrals: refs[0], discounts: { given: Number(discounts[0].given) / 10, n: discounts[0].n },
    signups: signups.map((x) => ({ day: x.day, n: x.n })), revenueDaily: revenue.map((x) => ({ day: x.day, n: Number(x.n) / 10 })),
    byPlan: plans.map((p) => ({ id: p.id, fa: p.fa, n: byPlan.find((x) => x.plan === p.id)?.n ?? 0 })),
  });
}
