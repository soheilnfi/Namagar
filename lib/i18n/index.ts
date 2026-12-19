// Interface language (spec: Persian first, English second). Strings are written in Persian in the code;
// `tr` looks the English up by the Persian text, so untranslated text simply stays Persian.
import { EN } from "./en";
export type Lang = "fa" | "en";
export const LANG_COOKIE = "ng.lang";
export const isLang = (x: unknown): x is Lang => x === "fa" || x === "en";
export const dirOf = (l: Lang) => (l === "en" ? "ltr" : "rtl");
export function tr(lang: Lang, s: string): string { return lang === "en" ? EN[s] ?? s : s; }
/** Persian digits and separators → Latin, for English pages that print numbers formatted in Persian. */
export const latinDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/٬/g, ",").replace(/٫/g, ".");
