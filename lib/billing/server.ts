import { db } from "../server/db";
import { getSetting } from "../server/settings";
import { freePlan, getPlans } from "./catalog";
import { openLimits } from "./entitlements";
import type { PlanId, Limits } from "./plans";
export type UserPlan = { id: PlanId; fa: string; expiresAt: Date | null; limits: Limits; via?: "org";
  /** The platform is free for everyone now: `limits` are the open ones, whatever the plan is. */ open: boolean;
  /** How a message names whose limit it is. */ scope: string };
/** Is everything open to everyone (admin panel, settings, payments)? */
export async function freeForAll() { return (await getSetting("billing")).freeForAll; }
/** Limits of a visitor who has not signed in. */
export async function guestLimits(): Promise<Limits> { return (await freeForAll()) ? openLimits(await getPlans()) : (await freePlan()).limits; }
/** The plan in force for each user: the personal subscription, or the plan of an organisation they belong to — whichever is higher. */
export async function userPlans(userIds: number[]): Promise<Map<number, UserPlan>> {
  // an organisation covers only as many members as it has seats, in the order they joined
  const r = await db.query(`SELECT user_id, plan, expires_at, false AS org FROM subscriptions WHERE user_id = ANY($1::bigint[]) AND expires_at > now()
    UNION ALL SELECT m.user_id, o.plan, o.expires_at, true FROM org_members m JOIN orgs o ON o.id=m.org_id
      WHERE m.user_id = ANY($1::bigint[]) AND m.accepted_at IS NOT NULL AND o.plan IS NOT NULL AND o.expires_at > now()
      AND (SELECT count(*) FROM org_members x WHERE x.org_id=m.org_id AND x.accepted_at IS NOT NULL AND (x.accepted_at, x.email) <= (m.accepted_at, m.email)) <= o.seats`, [userIds]);
  const plans = await getPlans(); const open = await freeForAll(); const all = open ? openLimits(plans) : null; const rank = (id: string) => plans.findIndex((x) => x.id === id);
  const free = plans.find((x) => !x.monthlyToman) ?? plans[0];
  return new Map(userIds.map((userId) => {
    const row = r.rows.filter((x) => Number(x.user_id) === userId && rank(x.plan) >= 0).sort((a, b) => rank(b.plan) - rank(a.plan))[0];
    const p = plans.find((x) => x.id === row?.plan) ?? free;
    return [userId, { id: p.id, fa: p.fa, expiresAt: row ? row.expires_at : null, limits: all ?? p.limits, open, scope: open ? "برای هر کاربر" : "در اشتراک شما", ...(row?.org ? { via: "org" as const } : {}) }];
  }));
}
export async function userPlan(userId: number): Promise<UserPlan> {
  return (await userPlans([userId])).get(userId)!;
}
