// Discount codes: create, edit, pause, and usage.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";

export async function GET(req: NextRequest) {
  const s = await staff(req, "plans"); if (isErr(s)) return s;
  const rows = (await db.query(`SELECT d.*, (SELECT coalesce(sum(list_rial-amount_rial),0) FROM payments p WHERE p.discount_code=d.code AND p.status='paid')::bigint AS given_rial,
    (SELECT coalesce(sum(amount_rial),0) FROM payments p WHERE p.discount_code=d.code AND p.status='paid')::bigint AS revenue_rial FROM discount_codes d ORDER BY created_at DESC`)).rows;
  return NextResponse.json({ rows });
}
const Code = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/), percent: z.number().int().min(1).max(100), plans: z.array(z.string().max(30)).max(20).nullable(),
  minMonths: z.number().int().min(1).max(36), maxUses: z.number().int().min(1).nullable(), perUser: z.number().int().min(1).max(100), startsAt: z.string().nullable(), expiresAt: z.string().nullable(),
  active: z.boolean(), note: z.string().max(200).nullable() });
const Body = z.discriminatedUnion("act", [z.object({ act: z.literal("save"), d: Code }), z.object({ act: z.literal("delete"), code: z.string().max(30) })]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "plans"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر" }, { status: 400 });
  if (p.data.act === "delete") {
    const used = (await db.query("SELECT used FROM discount_codes WHERE code=$1", [p.data.code])).rows[0];
    if (used?.used > 0) return NextResponse.json({ error: "این کد استفاده شده؛ غیرفعالش کنید تا سابقه بماند" }, { status: 409 });
    await db.query("DELETE FROM discount_codes WHERE code=$1", [p.data.code]); await adminLog(s, "discount.delete", `discount:${p.data.code}`, null, null);
    return NextResponse.json({ ok: true });
  }
  const d = p.data.d; const dt = (x: string | null) => (x && !isNaN(Date.parse(x)) ? new Date(x) : null);
  const before = (await db.query("SELECT * FROM discount_codes WHERE code=$1", [d.code])).rows[0] ?? null;
  await db.query(`INSERT INTO discount_codes(code,percent,plans,min_months,max_uses,per_user,starts_at,expires_at,active,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    ON CONFLICT (code) DO UPDATE SET percent=EXCLUDED.percent, plans=EXCLUDED.plans, min_months=EXCLUDED.min_months, max_uses=EXCLUDED.max_uses, per_user=EXCLUDED.per_user,
    starts_at=EXCLUDED.starts_at, expires_at=EXCLUDED.expires_at, active=EXCLUDED.active, note=EXCLUDED.note`,
    [d.code, d.percent, d.plans?.length ? d.plans : null, d.minMonths, d.maxUses, d.perUser, dt(d.startsAt), dt(d.expiresAt), d.active, d.note]);
  await adminLog(s, "discount.save", `discount:${d.code}`, before, d); return NextResponse.json({ ok: true });
}
