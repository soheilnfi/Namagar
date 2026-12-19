import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";
import { CHANNELS } from "@/lib/server/channels";
import { checkChannels } from "@/lib/alerts/validate";

type Ctx = { params: Promise<{ id: string }> };
const id = async (c: Ctx) => { const v = (await c.params).id; return /^\d{1,18}$/.test(v) ? v : null; };
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const aid = await id(ctx); if (!aid) return bad("bad id");
  const p = z.object({ active: z.boolean().optional(), paused: z.boolean().optional(), group: z.string().trim().max(40).nullable().optional(), duplicate: z.boolean().optional(),
    note: z.string().max(300).optional(), channels: z.array(z.enum(CHANNELS)).min(1).max(9).optional() }).safeParse(await req.json().catch(() => null)); if (!p.success) return bad("bad request");
  if (p.data.duplicate) { // copy as a new, active alert (counts toward the cap)
    const plan = await userPlan(u.id);
    const r = await db.query(`INSERT INTO alerts(user_id,symbol,kind,value,note,repeat,cooldown_sec,expires_at,channels,params,group_name,portfolio_id)
      SELECT user_id,symbol,kind,value,note,repeat,cooldown_sec,expires_at,channels,params,group_name,portfolio_id FROM alerts
      WHERE id=$1 AND user_id=$2 AND (SELECT count(*) FROM alerts WHERE user_id=$2 AND active) < $3 RETURNING id`, [aid, u.id, plan.limits.alerts]);
    if (!r.rows[0]) return bad(`سقف هشدار فعال در اشتراک شما ${plan.limits.alerts} است`, 402);
    return NextResponse.json({ id: Number(r.rows[0].id) });
  }
  if (p.data.paused != null) await db.query("UPDATE alerts SET paused=$3 WHERE id=$1 AND user_id=$2", [aid, u.id, p.data.paused]);
  if (p.data.group !== undefined) await db.query("UPDATE alerts SET group_name=$3 WHERE id=$1 AND user_id=$2", [aid, u.id, p.data.group || null]);
  if (p.data.note != null) await db.query("UPDATE alerts SET note=$3 WHERE id=$1 AND user_id=$2", [aid, u.id, p.data.note]);
  if (p.data.channels) { const e = await checkChannels(u.id, p.data.channels); if (e) return bad(e, 402); await db.query("UPDATE alerts SET channels=$3 WHERE id=$1 AND user_id=$2", [aid, u.id, p.data.channels]); }
  if (p.data.active === undefined) return NextResponse.json({ ok: true });
  if (p.data.active) {
    const plan = await userPlan(u.id);
    const r = await db.query(`UPDATE alerts SET active=true, last_price=NULL, state='{}' WHERE id=$1 AND user_id=$2 AND (SELECT count(*) FROM alerts WHERE user_id=$2 AND active) < $3 RETURNING id`, [aid, u.id, plan.limits.alerts]);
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
