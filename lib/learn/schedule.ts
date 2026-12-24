// Publishing plan: two articles a day at fixed Tehran times, and the rule the scheduler uses to pick what is due.
// Tehran has no daylight saving (UTC+03:30 all year), so the slots are fixed UTC instants.
export const PLAN_START = "2026-12-25";            // first publishing day (Tehran date)
export const SLOTS_TEHRAN = ["09:00", "17:00"];     // morning and late afternoon
const TEHRAN_OFFSET_MIN = 210;

/** Publish time of the n-th article of the plan (0-based). */
export function slotAt(n: number, start = PLAN_START, slots = SLOTS_TEHRAN): Date {
  const day = Math.floor(n / slots.length); const [h, m] = slots[n % slots.length].split(":").map(Number); const [y, mo, d] = start.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + day, h, m) - TEHRAN_OFFSET_MIN * 60_000);
}
export type Schedulable = { slug: string; status: string; scheduledAt: Date | string | null; words: number; pillar?: boolean };
/** A scheduled article is never published as a stub: below this many words it stays where it is and is reported. */
export const MIN_WORDS = 400;
/** Rows the scheduler should publish now, oldest slot first; `held` are due but too thin to go out. */
export function dueSelection<T extends Schedulable>(rows: T[], now: Date): { due: T[]; held: T[] } {
  const at = (r: T) => new Date(r.scheduledAt as string | Date).getTime();
  const ready = rows.filter((r) => r.status === "scheduled" && r.scheduledAt != null && at(r) <= now.getTime()).sort((a, b) => at(a) - at(b) || a.slug.localeCompare(b.slug));
  return { due: ready.filter((r) => r.words >= MIN_WORDS), held: ready.filter((r) => r.words < MIN_WORDS) };
}
