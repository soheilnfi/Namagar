// What a plan still covers for things that were set up while it was paid: the workers ask again on every run.
import type { Limits } from "./plans";

type Plan = { expiresAt: Date | null; limits: Limits; open?: boolean };
export const PAID_CHANNELS: string[] = ["sms", "call", "email", "telegram", "bale", "eitaa"];
export const channelAllowed = (channel: string, plan: Plan) => (channel === "push" ? plan.limits.pushAlerts : !PAID_CHANNELS.includes(channel) || !!plan.open || !!plan.expiresAt);
/** The limits while the platform is free for everyone: the most generous value of each limit in any plan. */
export function openLimits(plans: { limits: Limits }[]): Limits {
  const out = { ...plans[0].limits } as Record<string, number | boolean>;
  for (const { limits } of plans) for (const [k, v] of Object.entries(limits)) out[k] = typeof v === "boolean" ? v || !!out[k] : Math.max(v, Number(out[k] ?? 0));
  return out as Limits;
}
/** Screener alerts are costly to evaluate, so they have a cap of their own. */
export const liveScreenerCap = (limits: Limits) => Math.max(1, Math.min(10, limits.screenerSaved));

/** Ids of the running alerts past their owner's caps. The oldest stay covered; renewing brings the rest back. */
export function alertsOverPlan(alerts: { id: string | number; user_id: string | number; kind: string }[], plans: Map<number, Plan>): Set<number> {
  const over = new Set<number>(); const used = new Map<number, { all: number; screeners: number }>();
  for (const a of [...alerts].sort((x, y) => Number(x.id) - Number(y.id))) {
    const user = Number(a.user_id); const plan = plans.get(user); const u = used.get(user) ?? { all: 0, screeners: 0 }; used.set(user, u);
    const screener = a.kind === "screener";
    if (!plan || u.all >= plan.limits.alerts || (screener && u.screeners >= liveScreenerCap(plan.limits))) { over.add(Number(a.id)); continue; }
    u.all++; if (screener) u.screeners++;
  }
  return over;
}
