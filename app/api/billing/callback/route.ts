import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { verifyPayment } from "@/lib/billing/zarinpal";
import { applyPayment } from "@/lib/billing/activate";
import { HOLD_MINUTES, discountTaken } from "@/lib/billing/discounts";

// The browser's Status param is never trusted: we always verify with the gateway,
// using the amount stored on our side.
export async function GET(req: NextRequest) {
  const authority = req.nextUrl.searchParams.get("Authority") || "";
  const back = (q: string) => NextResponse.redirect(new URL(`/pricing?${q}`, process.env.PUBLIC_URL || req.nextUrl.origin));
  if (!/^[A-Za-z0-9]{10,64}$/.test(authority)) return back("pay=failed");
  const pay = (await db.query("SELECT id, user_id, amount_rial, status, discount_code, created_at < now() - make_interval(mins => $2) AS late FROM payments WHERE authority=$1", [authority, HOLD_MINUTES])).rows[0];
  if (!pay) return back("pay=failed");
  if (pay.status === "paid") return back("pay=ok");
  if (req.nextUrl.searchParams.get("Status") !== "OK") {
    await db.query("UPDATE payments SET status='failed' WHERE id=$1 AND status='pending'", [pay.id]);
    return back("pay=cancelled");
  }
  const fail = async () => { await db.query("UPDATE payments SET status='failed' WHERE id=$1 AND status='pending'", [pay.id]); return back("pay=failed"); };
  const verify = () => verifyPayment(authority, Number(pay.amount_rial)).catch(() => ({ ok: false as const, refId: undefined, cardPan: undefined }));
  // a discounted payment finished after its hold gets the price only if the code still has a use for it;
  // otherwise it is not verified, and the gateway returns the money
  const late = !!(pay.discount_code && pay.late);
  let v = late ? null : await verify();
  if (v && !v.ok) return fail();
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    if (late && !(await discountTaken(c, pay.discount_code, Number(pay.user_id), pay.id))) v = await verify();
    if (!v?.ok) { await c.query("ROLLBACK"); return await fail(); }
    await applyPayment(c, pay.id, v.refId!, v.cardPan); await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  return back("pay=ok");
}
