import { db } from "../server/db";
import { PLANS, type PlanId, type Limits } from "./plans";
export async function userPlan(userId: number): Promise<{ id: PlanId; expiresAt: Date | null; limits: Limits }> {
  const r = await db.query("SELECT plan, expires_at FROM subscriptions WHERE user_id=$1 AND expires_at > now()", [userId]);
  const row = r.rows[0]; const p = PLANS.find((x) => x.id === row?.plan) ?? PLANS[0];
  return { id: p.id, expiresAt: row ? row.expires_at : null, limits: p.limits };
}
