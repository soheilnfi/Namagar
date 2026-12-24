// Rules of the admin "community" section that need no database: what a contest may look like, and the listing filters.

export type ContestIn = { title: string; currency: "IRT" | "USDT"; initial: number; startsAt: string; endsAt: string };
export type ContestRow = { currency: string; initial: number };

/** Why this contest cannot be saved, or null. `prev` and `players` describe the contest being edited. */
export function contestError(c: ContestIn, prev: ContestRow | null = null, players = 0): string | null {
  const a = Date.parse(c.startsAt), b = Date.parse(c.endsAt);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "تاریخ شروع یا پایان نامعتبر است";
  if (b <= a) return "پایان باید بعد از شروع باشد";
  if (b - a > 366 * 86400_000) return "مسابقه بیش از یک سال نمی‌شود";
  if (!(c.initial > 0)) return "موجودی اولیه باید مثبت باشد";
  // accounts were opened with the old currency and balance: changing them now would make the ranking unfair
  if (prev && players > 0 && (prev.currency !== c.currency || Number(prev.initial) !== c.initial)) return "بعد از ثبت‌نام اولین شرکت‌کننده، ارز و موجودی اولیه تغییر نمی‌کند";
  return null;
}

export const contestState = (startsAt: string | Date, endsAt: string | Date, now = Date.now()): "upcoming" | "running" | "ended" =>
  now < new Date(startsAt).getTime() ? "upcoming" : now < new Date(endsAt).getTime() ? "running" : "ended";

export const LISTING_FILTERS = ["", "hidden", "paid", "free", "protected"] as const;
export type ListingFilter = (typeof LISTING_FILTERS)[number];
/** SQL condition for a listing filter. Only fixed strings: nothing from the request reaches the query text. */
export function listingWhere(f: string): string {
  return f === "hidden" ? "l.hidden" : f === "paid" ? "l.price_toman > 0" : f === "free" ? "l.price_toman = 0" : f === "protected" ? "l.mode = 'protected'" : "TRUE";
}
