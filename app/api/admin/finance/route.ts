// Financial report: payments with filters, monthly revenue by plan, discount cost, CSV export, manual refund marking.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog, csv } from "@/lib/server/admin";

export async function GET(req: NextRequest) {
  const s = await staff(req, "finance"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams; const args: unknown[] = []; const where: string[] = [];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace("?", `$${args.length}`)); };
  if (sp.get("status")) add("p.status=?", sp.get("status"));
  if (sp.get("plan")) add("p.plan=?", sp.get("plan"));
  if (sp.get("from")) add("p.created_at >= ?::date", sp.get("from"));
  if (sp.get("to")) add("p.created_at < ?::date + 1", sp.get("to"));
  if (sp.get("q")) { args.push(`%${sp.get("q")!.toLowerCase().slice(0, 80)}%`); const n = `$${args.length}`; where.push(`(lower(u.email) LIKE ${n} OR p.ref_id LIKE ${n} OR p.discount_code LIKE upper(${n}))`); }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const sql = `SELECT p.id, p.created_at, p.paid_at, u.email, p.plan, p.months, p.amount_rial/10 AS toman, p.list_rial/10 AS list_toman, p.discount_code, p.org_id, p.status, p.ref_id, p.card_pan
    FROM payments p JOIN users u ON u.id=p.user_id ${w} ORDER BY p.created_at DESC`;
  if (sp.get("format") === "csv") return csv("namagar-payments", (await db.query(sql + " LIMIT 100000", args)).rows);
  const [rows, totals, monthly, byPlan] = await Promise.all([
    db.query(sql + " LIMIT 300", args).then((r) => r.rows),
    db.query(`SELECT count(*)::int n, coalesce(sum(p.amount_rial) FILTER (WHERE p.status='paid'),0)/10 AS paid, count(*) FILTER (WHERE p.status='paid')::int paid_n,
      count(*) FILTER (WHERE p.status='failed')::int failed, count(*) FILTER (WHERE p.status='refunded')::int refunded, coalesce(sum(p.list_rial-p.amount_rial) FILTER (WHERE p.status='paid'),0)/10 AS discounts
      FROM payments p JOIN users u ON u.id=p.user_id ${w}`, args).then((r) => r.rows[0]),
    db.query(`SELECT to_char(date_trunc('month', paid_at),'YYYY-MM') AS month, plan, sum(amount_rial)/10 AS toman, count(*)::int n FROM payments WHERE status='paid' AND paid_at > now()-interval '12 months' GROUP BY 1,2 ORDER BY 1`).then((r) => r.rows),
    db.query(`SELECT plan, months, count(*)::int n, sum(amount_rial)/10 AS toman FROM payments WHERE status='paid' GROUP BY 1,2 ORDER BY 4 DESC`).then((r) => r.rows),
  ]);
  const num = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" && /^\d+(\.\d+)?$/.test(v) && k !== "ref_id" ? Number(v) : v]));
  return NextResponse.json({ rows: rows.map(num), totals: num(totals), monthly: monthly.map(num), byPlan: byPlan.map(num) });
}
const Body = z.object({ act: z.literal("refund"), id: z.string().uuid(), note: z.string().min(3).max(300), revoke: z.boolean() });
export async function POST(req: NextRequest) {
  const s = await staff(req, "finance"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر (توضیح لازم است)" }, { status: 400 });
  const pay = (await db.query("UPDATE payments SET status='refunded' WHERE id=$1 AND status='paid' RETURNING user_id, plan, amount_rial", [p.data.id])).rows[0];
  if (!pay) return NextResponse.json({ error: "پرداخت موفقی با این شناسه نیست" }, { status: 404 });
  if (p.data.revoke) await db.query("DELETE FROM subscriptions WHERE user_id=$1 AND plan=$2", [pay.user_id, pay.plan]);
  await adminLog(s, "payment.refund", `payment:${p.data.id}`, { status: "paid" }, { status: "refunded", note: p.data.note, revoke: p.data.revoke, toman: Number(pay.amount_rial) / 10 });
  return NextResponse.json({ ok: true });
}
