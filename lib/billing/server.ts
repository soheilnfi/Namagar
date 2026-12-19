import { db } from "../server/db";
import { PLANS, type PlanId, type Limits } from "./plans";
export async function userPlan(userId: number): Promise<{ id: PlanId; expiresAt: Date | null; limits: Limits; via?: "org" }> {
  // personal subscription, or the plan of an organisation the user belongs to — whichever is higher
  const r = await db.query(`SELECT plan, expires_at, false AS org FROM subscriptions WHERE user_id=$1 AND expires_at > now()
    UNION ALL SELECT o.plan, o.expires_at, true FROM org_members m JOIN orgs o ON o.id=m.org_id WHERE m.user_id=$1 AND m.accepted_at IS NOT NULL AND o.plan IS NOT NULL AND o.expires_at > now()`, [userId]);
  const rank = (id: string) => PLANS.findIndex((x) => x.id === id);
  const row = r.rows.sort((a, b) => rank(b.plan) - rank(a.plan))[0]; const p = PLANS.find((x) => x.id === row?.plan) ?? PLANS[0];
  return { id: p.id, expiresAt: row ? row.expires_at : null, limits: p.limits, ...(row?.org ? { via: "org" as const } : {}) };
}
