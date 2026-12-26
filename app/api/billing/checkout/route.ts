import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { priceToman, planById, periods } from "@/lib/billing/catalog";
import { getSetting } from "@/lib/server/settings";
import { payUrlOf, requestPayment } from "@/lib/billing/zarinpal";
import { HOLD_MINUTES, discountTaken } from "@/lib/billing/discounts";
import { checkDiscount } from "@/lib/server/account";

const Body = z.object({ plan: z.string().regex(/^[a-z0-9_-]{1,30}$/), months: z.number().int().min(1).max(36), discount: z.string().max(30).optional(), orgId: z.number().int().optional(), preview: z.boolean().optional() });
/** Price is always computed here; the client never sends an amount. preview:true returns the price without starting a payment. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("ابتدا وارد شوید", 401);
  if (limited(`pay:${u.id}`, 30, 3600_000)) return bad("تلاش زیاد؛ بعداً امتحان کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  const billing = await getSetting("billing");
  if (billing.freeForAll) return bad("فعلاً همه‌ی امکانات برای همه رایگان است و چیزی فروخته نمی‌شود", 409);
  if (!billing.gatewayOpen && !p.data.preview) return bad("خرید اشتراک موقتاً بسته است", 503);
  if (!(await periods()).some((x) => x.months === p.data.months)) return bad("این دوره فروخته نمی‌شود");
  const list = await priceToman(p.data.plan, p.data.months); if (!list) return bad("این طرح فروخته نمی‌شود");
  let seats = 1;
  if (p.data.orgId) { // organisation plan: owner pays per seat
    const o = (await db.query("SELECT seats FROM orgs WHERE id=$1 AND owner_id=$2", [p.data.orgId, u.id])).rows[0]; if (!o) return bad("سازمان پیدا نشد", 404);
    seats = o.seats;
  }
  let percent = 0, code: string | null = null;
  if (p.data.discount?.trim()) { const d = await checkDiscount(p.data.discount, u.id, p.data.plan, p.data.months); if (typeof d === "string") return bad(d); percent = d.percent; code = d.code; }
  const vat = billing.vatPct;
  const listToman = list * seats; const toman = Math.round((listToman * (100 - percent) * (100 + vat)) / 10000 / 1000) * 1000;
  if (p.data.preview) return NextResponse.json({ listToman, toman, percent, seats, vat });
  if (toman <= 0) return bad("مبلغ صفر را نمی‌توان پرداخت کرد؛ با پشتیبانی تماس بگیرید");
  const origin = process.env.PUBLIC_URL || req.nextUrl.origin;
  // the payment row is written before the gateway is asked, so that it holds its use of the discount code
  let id = "";
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    if (code) {
      // pressing "pay" again on the same order goes back to the payment already open
      const open = (await c.query(`SELECT authority FROM payments WHERE user_id=$1 AND plan=$2 AND months=$3 AND discount_code=$4 AND amount_rial=$5 AND org_id IS NOT DISTINCT FROM $6 AND status='pending' AND authority IS NOT NULL
        AND created_at > now() - make_interval(mins => $7) ORDER BY created_at DESC LIMIT 1`, [u.id, p.data.plan, p.data.months, code, toman * 10, p.data.orgId ?? null, HOLD_MINUTES])).rows[0];
      if (open) { await c.query("COMMIT"); return NextResponse.json({ payUrl: payUrlOf(open.authority) }); }
      const taken = await discountTaken(c, code, u.id);
      if (taken) { await c.query("ROLLBACK"); return bad(taken); }
    }
    id = (await c.query("INSERT INTO payments(user_id,plan,months,amount_rial,list_rial,discount_code,org_id,gateway) VALUES($1,$2,$3,$4,$5,$6,$7,'zarinpal') RETURNING id",
      [u.id, p.data.plan, p.data.months, toman * 10, listToman * 10, code, p.data.orgId ?? null])).rows[0].id;
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  let payUrl: string;
  try {
    const g = await requestPayment(toman * 10, `${origin}/api/billing/callback`, `اشتراک ${(await planById(p.data.plan))!.fa} نماگر — ${p.data.months} ماه${seats > 1 ? ` — ${seats} کاربر` : ""}`);
    await db.query("UPDATE payments SET authority=$2 WHERE id=$1", [id, g.authority]); payUrl = g.payUrl;
  } catch (e) { await db.query("UPDATE payments SET status='failed' WHERE id=$1", [id]); throw e; }
  return NextResponse.json({ payUrl });
}
