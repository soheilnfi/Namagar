import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { priceToman, planById } from "@/lib/billing/plans";
import { requestPayment } from "@/lib/billing/zarinpal";

const Body = z.object({ plan: z.enum(["basic", "pro", "premium"]), months: z.union([z.literal(1), z.literal(3), z.literal(12)]) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("ابتدا وارد شوید", 401);
  if (limited(`pay:${u.id}`, 10, 3600_000)) return bad("تلاش زیاد؛ بعداً امتحان کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("bad request");
  const toman = priceToman(p.data.plan, p.data.months); if (!toman) return bad("bad plan");
  const amountRial = toman * 10;
  const origin = process.env.PUBLIC_URL || req.nextUrl.origin;
  const { authority, payUrl } = await requestPayment(amountRial, `${origin}/api/billing/callback`, `اشتراک ${planById(p.data.plan)!.fa} نماگر — ${p.data.months} ماه`);
  await db.query("INSERT INTO payments(user_id,plan,months,amount_rial,gateway,authority) VALUES($1,$2,$3,$4,'zarinpal',$5)", [u.id, p.data.plan, p.data.months, amountRial, authority]);
  return NextResponse.json({ payUrl });
}
