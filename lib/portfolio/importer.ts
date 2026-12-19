// Broker and exchange file import (spec §11). The file is untrusted text: parsed as CSV only, never evaluated
// (no formulas, no macros); size and row caps; every row validated. Column names are matched loosely,
// Persian or English, since broker exports differ and change without notice.
import { jalaliToGregorian } from "../tse/jalali";
import type { Tx } from "./calc";

export const MAX_BYTES = 1_000_000, MAX_ROWS = 5000;
const digits = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
export const num = (s: string) => { const x = digits(s ?? "").replace(/[٬,\s'"]/g, "").replace("٫", ".").replace(/^\((.*)\)$/, "-$1"); return x === "" ? NaN : Number(x); };

/** RFC 4180-ish CSV with auto-detected delimiter (comma, semicolon or tab). */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, ""); const first = t.split(/\r?\n/, 1)[0] ?? "";
  const delim = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true; else if (ch === delim) { row.push(cell); cell = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; if (rows.length > MAX_ROWS + 1) break; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c));
}
const COLS: Record<string, RegExp> = {
  date: /^(تاریخ|date|time|زمان|datetime|created)/i, symbol: /(نماد|symbol|pair|market|بازار|ارز|coin|asset|سهم)/i, side: /(نوع|side|type|عملیات|خرید.?\/.?فروش|direction)/i,
  qty: /(تعداد|حجم|مقدار|qty|quantity|amount|volume|size)/i, price: /(قیمت|price|نرخ|rate)/i, fee: /(کارمزد|fee|commission)/i, total: /(مبلغ|ارزش|total|value)/i,
};
export function detectColumns(header: string[]) {
  const out: Partial<Record<keyof typeof COLS, number>> = {};
  for (const k of Object.keys(COLS) as (keyof typeof COLS)[]) { const i = header.findIndex((h, j) => COLS[k].test(h) && !Object.values(out).includes(j)); if (i >= 0) out[k] = i; }
  return out;
}
/** Jalali (1403/05/12, optional time) or Gregorian (2024-08-02, 2024/08/02 10:00). Noon Tehran when there is no time. */
export function parseDate(s: string): number | null {
  const m = /^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(digits(s).trim()); if (!m) return null;
  const [y, mo, d, hh, mi] = [+m[1], +m[2], +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const base = y < 1700 ? jalaliToGregorian(y, mo, d) : new Date(Date.UTC(y, mo - 1, d));
  const t = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), hh, mi) / 1000 - 3.5 * 3600; // Tehran time
  return Number.isFinite(t) ? t : null;
}
export function parseSide(s: string): "buy" | "sell" | null {
  const x = s.trim().toLowerCase();
  if (/خرید|buy|bid|^b$/.test(x)) return "buy"; if (/فروش|sell|ask|^s$/.test(x)) return "sell"; return null;
}
export type ImportRow = { line: number; tx?: Omit<Tx, "id">; raw: string; error?: string; symbolIn?: string };
/**
 * Turn CSV text into transactions. `resolve` maps the file's symbol text to an instrument symbol and a price factor
 * (e.g. rial → toman = 0.1), or null when unknown.
 */
export function importCsv(text: string, resolve: (s: string) => { symbol: string; factor: number } | null): { rows: ImportRow[]; columns: Record<string, number>; error?: string } {
  if (text.length > MAX_BYTES) return { rows: [], columns: {}, error: "فایل بزرگ‌تر از ۱ مگابایت است" };
  const all = parseCsv(text); if (all.length < 2) return { rows: [], columns: {}, error: "فایل خالی است یا سطر عنوان ندارد" };
  if (all.length > MAX_ROWS + 1) return { rows: [], columns: {}, error: `حداکثر ${MAX_ROWS} سطر` };
  const c = detectColumns(all[0]);
  const missing = (["date", "symbol", "side", "qty"] as const).filter((k) => c[k] == null); if (c.price == null && c.total == null) missing.push("price" as never);
  if (missing.length) return { rows: [], columns: c as Record<string, number>, error: `این ستون‌ها پیدا نشد: ${missing.map((k) => ({ date: "تاریخ", symbol: "نماد", side: "نوع (خرید/فروش)", qty: "تعداد", price: "قیمت یا مبلغ" })[k as string]).join("، ")}` };
  const rows = all.slice(1).map((r, i): ImportRow => {
    const line = i + 2; const raw = r.join(" | ").slice(0, 200);
    const at = parseDate(r[c.date!] ?? ""); if (at == null) return { line, raw, error: "تاریخ نامعتبر" };
    const side = parseSide(r[c.side!] ?? ""); if (!side) return { line, raw, error: "نوع معامله نامشخص" };
    const res = resolve(r[c.symbol!] ?? ""); if (!res) return { line, raw, error: "نماد ناشناخته", symbolIn: r[c.symbol!] };
    const qty = Math.abs(num(r[c.qty!])); let price = c.price != null ? num(r[c.price]) : NaN;
    if (!(price > 0) && c.total != null) price = Math.abs(num(r[c.total])) / qty;
    const fee = c.fee != null ? Math.abs(num(r[c.fee])) || 0 : 0;
    if (!(qty > 0) || !(price > 0)) return { line, raw, error: "تعداد یا قیمت نامعتبر" };
    if (at > Date.now() / 1000 + 3600) return { line, raw, error: "تاریخ در آینده" };
    return { line, raw, tx: { symbol: res.symbol, side, qty, price: price * res.factor, fee: fee * res.factor, at, note: "ورود از فایل" } };
  });
  return { rows, columns: c as Record<string, number> };
}
