// Live plan catalog: the plans table (edited in the admin panel), seeded once from DEFAULT_PLANS.
import { db } from "../server/db";
import { getSetting } from "../server/settings";
import { DEFAULT_PLANS, priceOf, type Limits, type Plan, type PlanId } from "./plans";

let cache: { at: number; v: Plan[] } | null = null;
export function invalidatePlans() { cache = null; }
const row = (r: Record<string, unknown>): Plan => ({ id: String(r.id), fa: String(r.fa), monthlyToman: Number(r.monthly_toman), limits: { ...DEFAULT_PLANS[0].limits, ...(r.limits as Limits) }, perks: r.perks as string[], active: !!r.active, public: !!r.public, position: Number(r.position) });

/** All plans, lowest tier first. The first plan with price 0 is the free tier everyone falls back to. */
export async function getPlans(): Promise<Plan[]> {
  if (cache && Date.now() - cache.at < 15_000) return cache.v;
  let r = await db.query("SELECT * FROM plans ORDER BY position, monthly_toman").catch(() => ({ rows: [] as Record<string, unknown>[] }));
  if (!r.rows.length) {
    for (const [i, p] of DEFAULT_PLANS.entries()) await db.query("INSERT INTO plans(id,fa,monthly_toman,limits,perks,position) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING", [p.id, p.fa, p.monthlyToman, JSON.stringify(p.limits), JSON.stringify(p.perks), i]).catch(() => {});
    r = await db.query("SELECT * FROM plans ORDER BY position, monthly_toman").catch(() => ({ rows: [] }));
  }
  const v = r.rows.length ? r.rows.map(row) : DEFAULT_PLANS.map((p, i) => ({ ...p, active: true, public: true, position: i }));
  cache = { at: Date.now(), v }; return v;
}
export async function planById(id: PlanId) { return (await getPlans()).find((p) => p.id === id); }
export async function freePlan() { const ps = await getPlans(); return ps.find((p) => !p.monthlyToman) ?? ps[0]; }
export async function rank(id: PlanId) { return (await getPlans()).findIndex((p) => p.id === id); }
export async function periods() { return (await getSetting("billing")).periods; }
/** Server-side price for a purchasable plan; null when the plan or period is not on sale. */
export async function priceToman(plan: PlanId, months: number) {
  const ps = (await getPlans()).filter((p) => p.active); return priceOf(ps, await periods(), plan, months);
}
