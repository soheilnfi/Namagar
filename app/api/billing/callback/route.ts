import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { verifyPayment } from "@/lib/billing/zarinpal";
import { applyPayment } from "@/lib/billing/activate";

// The browser's Status param is never trusted: we always verify with the gateway,
// using the amount stored on our side.
export async function GET(req: NextRequest) {
  const authority = req.nextUrl.searchParams.get("Authority") || "";
  const back = (q: string) => NextResponse.redirect(new URL(`/pricing?${q}`, process.env.PUBLIC_URL || req.nextUrl.origin));
  if (!/^[A-Za-z0-9]{10,64}$/.test(authority)) return back("pay=failed");
  const pay = (await db.query("SELECT id, amount_rial, status FROM payments WHERE authority=$1", [authority])).rows[0];
  if (!pay) return back("pay=failed");
  if (pay.status === "paid") return back("pay=ok");
  if (req.nextUrl.searchParams.get("Status") !== "OK") {
    await db.query("UPDATE payments SET status='failed' WHERE id=$1 AND status='pending'", [pay.id]);
    return back("pay=cancelled");
  }
  const v = await verifyPayment(authority, Number(pay.amount_rial)).catch(() => ({ ok: false as const }));
  if (!v.ok) { await db.query("UPDATE payments SET status='failed' WHERE id=$1 AND status='pending'", [pay.id]); return back("pay=failed"); }
  const c = await db.connect();
  try {
    await c.query("BEGIN"); await applyPayment(c, pay.id, v.refId!, v.cardPan); await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  return back("pay=ok");
}
