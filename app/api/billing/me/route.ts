import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { userPlan } from "@/lib/billing/server";
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ plan: "free", payments: [] });
  const plan = await userPlan(u.id);
  const pays = await db.query("SELECT plan,months,amount_rial,status,ref_id,created_at,paid_at FROM payments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20", [u.id]);
  return NextResponse.json({ plan: plan.id, expiresAt: plan.expiresAt, payments: pays.rows });
}
