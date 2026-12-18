// Persian formatting: Jalali/Gregorian calendar, Persian/Latin digits, Tehran time.
export type Prefs = { digits: "fa" | "latn"; calendar: "jalali" | "gregorian"; theme: "dark" | "light" };
export const DEFAULT_PREFS: Prefs = { digits: "fa", calendar: "jalali", theme: "dark" };

const loc = (p: Prefs) => `${p.calendar === "jalali" ? "fa-IR-u-ca-persian" : "en-GB-u-ca-gregory"}-nu-${p.digits === "fa" ? "arabext" : "latn"}`;

export function fmtNum(n: number, p: Prefs, decimals?: number) {
  if (!Number.isFinite(n)) return "—";
  const d = decimals ?? autoDecimals(n);
  return new Intl.NumberFormat(p.digits === "fa" ? "fa-IR" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
}
export function autoDecimals(n: number) {
  const a = Math.abs(n);
  return a >= 1000 ? 0 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : 6;
}
export function fmtPct(n: number, p: Prefs) {
  const s = fmtNum(Math.abs(n), p, 2); return `${n > 0 ? "+" : n < 0 ? "−" : ""}${s}٪`;
}
export function fmtCompact(n: number, p: Prefs) {
  return new Intl.NumberFormat(p.digits === "fa" ? "fa-IR" : "en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);
}
/** t in unix seconds. Displayed in Tehran time. */
export function fmtTime(t: number, p: Prefs, withTime: boolean) {
  const o: Intl.DateTimeFormatOptions = { timeZone: "Asia/Tehran", year: "2-digit", month: "short", day: "numeric" };
  if (withTime) Object.assign(o, { year: undefined, hour: "2-digit", minute: "2-digit", hour12: false });
  return new Intl.DateTimeFormat(loc(p), o).format(new Date(t * 1000));
}
export function fmtDateTime(t: number, p: Prefs) {
  return new Intl.DateTimeFormat(loc(p), { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short", hour12: false }).format(new Date(t * 1000));
}
/** Normalise Arabic ي/ك to Persian and strip ZWNJ variants for search. */
export function normalizeFa(s: string) {
  return s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌‏]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).toLowerCase().trim();
}
