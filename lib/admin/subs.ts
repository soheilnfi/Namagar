// Pure helpers of the admin panel's subscription and broadcast sections: no database here, so they are tested in tests/adminSubs.test.ts.
import { z } from "zod";

export type SubStatus = "active" | "expiring" | "expired";
/** A subscription this close to its end is shown as "expiring". */
export const EXPIRING_DAYS = 7;
const DAY = 86_400_000;
export function subStatus(expiresAt: Date | string, now: Date = new Date()): SubStatus {
  const left = new Date(expiresAt).getTime() - now.getTime();
  return left <= 0 ? "expired" : left <= EXPIRING_DAYS * DAY ? "expiring" : "active";
}
/** Whole days until the end (negative: days since it ended). */
export const daysLeft = (expiresAt: Date | string, now: Date = new Date()) => Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / DAY);

export type SubEvent = { kind: "payment" | "grant" | "admin" | "referral"; at: Date | string | null | undefined; plan?: string | null };
/**
 * The last recorded thing that set or extended a subscription. It is only reported when the record agrees with the row:
 * a payment or an admin change for another plan cannot explain the current one, so the answer is then "unknown" (null) and not a guess.
 * A referral reward adds days to whatever plan the user has, so it carries no plan to compare.
 */
export function subSource(plan: string, events: SubEvent[]): { kind: SubEvent["kind"]; at: Date } | null {
  const seen = events.filter((e) => e.at != null && !Number.isNaN(new Date(e.at).getTime())).map((e) => ({ ...e, at: new Date(e.at!) })).sort((a, b) => b.at.getTime() - a.at.getTime());
  const last = seen[0]; if (!last) return null;
  if (last.kind !== "referral" && last.plan != null && last.plan !== plan) return null;
  return { kind: last.kind, at: last.at };
}

// ---- broadcast segments ----
export const Segment = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("all") }), z.object({ kind: z.literal("free") }), z.object({ kind: z.literal("paid") }), z.object({ kind: z.literal("staff") }),
  z.object({ kind: z.literal("plan"), plan: z.string().min(1).max(30) }),
  z.object({ kind: z.literal("new"), days: z.number().int().min(1).max(365) }),
]);
export type Segment = z.infer<typeof Segment>;
export const SEGMENT_FA: Record<Segment["kind"], string> = { all: "همه‌ی کاربران", free: "کاربران رایگان", paid: "مشترکان", plan: "دارندگان یک پلن", new: "عضوهای تازه", staff: "کارکنان" };
export function segmentFa(seg: Segment, planFa: (id: string) => string = (id) => id) {
  return seg.kind === "plan" ? `دارندگان پلن ${planFa(seg.plan)}` : seg.kind === "new" ? `عضوهای ${new Intl.NumberFormat("fa-IR").format(seg.days)} روز اخیر` : SEGMENT_FA[seg.kind];
}
/**
 * WHERE clause (over `users u`) of a segment. Banned and deleted accounts never receive a broadcast.
 * The plan of a user is decided the way lib/billing/server.ts `userPlan` does it: the highest-ranked known plan among the running personal
 * subscription and the running plan of an organisation the user has joined. `ranked` is every plan id, lowest tier first; `paid` the ones with a price.
 */
export function segmentWhere(seg: Segment, ranked: string[], paid: string[], firstArg = 1): { where: string; args: unknown[] } {
  const args: unknown[] = []; const arg = (v: unknown) => { args.push(v); return `$${firstArg + args.length - 1}`; };
  const base = "u.deleted_at IS NULL AND u.banned_at IS NULL";
  const eff = () => { const r = arg(ranked); return `(SELECT x.plan FROM (SELECT s.plan FROM subscriptions s WHERE s.user_id=u.id AND s.expires_at > now()
    UNION ALL SELECT o.plan FROM org_members m JOIN orgs o ON o.id=m.org_id WHERE m.user_id=u.id AND m.accepted_at IS NOT NULL AND o.plan IS NOT NULL AND o.expires_at > now()) x
    WHERE array_position(${r}::text[], x.plan) IS NOT NULL ORDER BY array_position(${r}::text[], x.plan) DESC LIMIT 1)`; };
  switch (seg.kind) {
    case "all": return { where: base, args };
    case "staff": return { where: `${base} AND u.role <> 'user'`, args };
    case "new": return { where: `${base} AND u.created_at > now() - make_interval(days => ${arg(seg.days)})`, args };
    case "paid": { const e = eff(); return { where: `${base} AND coalesce(${e} = ANY(${arg(paid)}::text[]), false)`, args }; }
    case "free": { const e = eff(); return { where: `${base} AND NOT coalesce(${e} = ANY(${arg(paid)}::text[]), false)`, args }; }
    case "plan": { const e = eff(); return { where: `${base} AND ${e} = ${arg(seg.plan)}`, args }; }
  }
}
/** A broadcast may only link inside the site: a path, never another host (`//host`, `/\host`) and nothing with spaces. */
export const okLink = (s: string) => s.length <= 200 && /^\/(?![/\\])[^\s\\]*$/.test(s);

/** `YYYY-MM-DD` picked by an admin → the last second of that day in Tehran (UTC+3:30, no daylight saving), or null when it is not a real date. */
export function endOfTehranDay(day: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T23:59:59+03:30`); if (Number.isNaN(d.getTime())) return null;
  // the Date constructor rolls 2027-02-31 over to March; refuse it instead
  return new Date(d.getTime() + 3.5 * 3_600_000).toISOString().slice(0, 10) === day ? d : null;
}
