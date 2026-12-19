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
/** Integers and toman prices: no forced decimals, at most one when the value has a fraction. */
export const fmtInt = (n: number, p: Prefs) => fmtNum(n, p, Number.isInteger(n) ? 0 : 1);
export function fmtPct(n: number, p: Prefs) {
  const s = fmtNum(Math.abs(n), p, 2); return `${n > 0 ? "+" : n < 0 ? "−" : ""}${s}٪`;
}
/** "۹۸۶ میلیارد": Persian unit words are wrapped in a right-to-left isolate so they read correctly inside LTR number cells. */
export function fmtCompact(n: number, p: Prefs) {
  if (!Number.isFinite(n)) return "—";
  const s = new Intl.NumberFormat(p.digits === "fa" ? "fa-IR" : "en-US", { notation: "compact", maximumFractionDigits: 2 }).format(Math.abs(n)).replace(/[\u200e\u200f]/g, "");
  const out = (n < 0 ? "−" : "") + s;
  return p.digits === "fa" ? `\u2067${out}\u2069` : out;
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
/** Latin digits inside a label (dates, codes) shown in the user's digit style. */
export const digits = (s: string, p: Prefs) => (p.digits === "fa" ? s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]) : s);
