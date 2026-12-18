import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";

type Ctx = { params: Promise<{ id: string }> };
const id = async (c: Ctx) => { const v = (await c.params).id; return /^\d{1,18}$/.test(v) ? v : null; };
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const aid = await id(ctx); if (!aid) return bad("bad id");
  const p = z.object({ active: z.boolean() }).safeParse(await req.json().catch(() => null)); if (!p.success) return bad("bad request");
  if (p.data.active) {
    const plan = await userPlan(u.id);
    const r = await db.query(`UPDATE alerts SET active=true, last_price=NULL WHERE id=$1 AND user_id=$2 AND (SELECT count(*) FROM alerts WHERE user_id=$2 AND active) < $3 RETURNING id`, [aid, u.id, plan.limits.alerts]);
    if (!r.rows[0]) return bad(`سقف هشدار فعال در اشتراک شما ${plan.limits.alerts} است`, 402);
  } else await db.query("UPDATE alerts SET active=false WHERE id=$1 AND user_id=$2", [aid, u.id]);
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const aid = await id(ctx); if (!aid) return bad("bad id");
  await db.query("DELETE FROM alerts WHERE id=$1 AND user_id=$2", [aid, u.id]);
  return NextResponse.json({ ok: true });
}
