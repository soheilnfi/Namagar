import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser, verifyPassword } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";
import { listPortfolios, createPortfolio, owned } from "@/lib/portfolio/server";

export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  return NextResponse.json({ portfolios: await listPortfolios(u.id), limit: (await userPlan(u.id)).limits.portfolios });
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = z.object({ name: z.string().trim().min(1).max(60) }).safeParse(await req.json().catch(() => null)); if (!p.success) return bad("نام لازم است");
  const { limits, scope } = await userPlan(u.id);
  const id = await createPortfolio(u.id, p.data.name, limits.portfolios);
  return id ? NextResponse.json({ id }) : bad(`سقف پرتفوی ${scope} ${limits.portfolios} است`, 402);
}
/** Deleting a portfolio needs the password again (spec §11). */
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`pdel:${u.id}`, 5, 900_000)) return bad("تلاش زیاد؛ بعداً امتحان کنید", 429);
  const p = z.object({ id: z.string(), password: z.string().min(1).max(200) }).safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  const row = (await db.query("SELECT password_hash FROM users WHERE id=$1", [u.id])).rows[0];
  if (!row || !(await verifyPassword(p.data.password, row.password_hash))) return bad("رمز نادرست است", 401);
  if (!(await owned(u.id, p.data.id))) return bad("not found", 404);
  await db.query("DELETE FROM portfolios WHERE id=$1 AND user_id=$2", [p.data.id, u.id]);
  return NextResponse.json({ ok: true });
}
