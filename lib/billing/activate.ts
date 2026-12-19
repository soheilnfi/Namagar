import type { PoolClient } from "pg";
import type { PlanId } from "./plans";
import { getPlans } from "./catalog";
import { rewardReferral } from "../server/account";

/**
 * New expiry when buying `months` of `plan`. Same plan: extend. Different plan:
 * the unused value of the old plan becomes days of the new one (pro-rata).
 */
export function newExpiry(now: Date, current: { plan: PlanId; expiresAt: Date } | null, plan: PlanId, months: number, monthly: (id: PlanId) => number = () => 1): Date {
  const day = 864e5; let start = now.getTime(); let bonusDays = 0;
  if (current && current.expiresAt.getTime() > start) {
    if (current.plan === plan) start = current.expiresAt.getTime();
    else {
      const left = (current.expiresAt.getTime() - start) / day;
      const oldDaily = monthly(current.plan) / 30, newDaily = (monthly(plan) || 1) / 30;
      bonusDays = (left * oldDaily) / newDaily;
    }
  }
  return new Date(start + (months * 30 + bonusDays) * day);
}

/** Applies a verified payment exactly once (status guard + row lock). */
export async function applyPayment(c: PoolClient, paymentId: string, refId: string, cardPan?: string): Promise<boolean> {
  const p = (await c.query("UPDATE payments SET status='paid', ref_id=$2, card_pan=$3, paid_at=now() WHERE id=$1 AND status='pending' RETURNING user_id, plan, months, discount_code, org_id", [paymentId, refId, cardPan ?? null])).rows[0];
  if (!p) return false;
  const plans = await getPlans(); const monthly = (id: PlanId) => plans.find((x) => x.id === id)?.monthlyToman ?? 0;
  if (p.discount_code) await c.query("UPDATE discount_codes SET used=used+1 WHERE code=$1", [p.discount_code]);
  await rewardReferral(c, paymentId);
  if (p.org_id) { // organisation purchase: the plan applies to every member through the org row
    const o = (await c.query("SELECT plan, expires_at FROM orgs WHERE id=$1 FOR UPDATE", [p.org_id])).rows[0];
    const exp = newExpiry(new Date(), o?.plan && o.expires_at ? { plan: o.plan, expiresAt: o.expires_at } : null, p.plan, p.months, monthly);
    await c.query("UPDATE orgs SET plan=$2, expires_at=$3 WHERE id=$1", [p.org_id, p.plan, exp]);
    return true;
  }
  const cur = (await c.query("SELECT plan, expires_at FROM subscriptions WHERE user_id=$1 FOR UPDATE", [p.user_id])).rows[0];
  const exp = newExpiry(new Date(), cur ? { plan: cur.plan, expiresAt: cur.expires_at } : null, p.plan, p.months, monthly);
  await c.query("INSERT INTO subscriptions(user_id,plan,expires_at) VALUES($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET plan=EXCLUDED.plan, expires_at=EXCLUDED.expires_at, updated_at=now()", [p.user_id, p.plan, exp]);
  return true;
}
