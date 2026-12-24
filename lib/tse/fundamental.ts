// Codal statements. Codal report pages embed their data as `var datasource = {...}`.
// We only ever JSON.parse that one literal (no HTML or script is evaluated), cap its size,
// and read cells by row/column, so a malformed report yields an empty table, never code.
import { fa } from "./parse";

type Cell = { rowSequence: number; columnSequence: number; colSpan?: number; value: unknown; cellGroupName: string; periodEndToDate?: string };
export type Datasource = { title_Fa?: string; periodEndToDate?: string; yearEndToDate?: string; period?: number; isAudited?: boolean; isConsolidated?: boolean; publishDateTime?: string;
  sheets: { code?: number; title_Fa?: string; tables: { aliasName?: string; title_Fa?: string | null; cells: Cell[] }[] }[] };

export function extractDatasource(html: string): Datasource | null {
  if (html.length > 5_000_000) return null;
  const i = html.indexOf("var datasource = "); if (i < 0) return null;
  const start = i + "var datasource = ".length; const end = html.indexOf("};", start); if (end < 0) return null;
  try { const d = JSON.parse(html.slice(start, end + 1)); return d && Array.isArray(d.sheets) ? d : null; } catch { return null; }
}

export type Grid = { head: string[][]; rows: { label: string; values: (number | string | null)[] }[] };
const num = (v: unknown): number | string | null => {
  const s = String(v ?? "").replace(/,/g, "").trim(); if (s === "") return null;
  const m = /^\(([\d.]+)\)$/.exec(s); if (m) return -Number(m[1]);
  return /^-?[\d.]+$/.test(s) ? Number(s) : fa(s);
};
const MAX_COLUMNS = 64, MAX_CELLS = 20_000;
/** Cells → header rows (expanded by colSpan) and body rows with the first column as label. Empty rows dropped. */
export function toGrid(cells: Cell[]): Grid {
  const head = new Map<number, string[]>(); const body = new Map<number, Map<number, unknown>>(); let width = 0;
  // positions come from the report itself: a huge one would allocate the machine's memory away
  const fits = (c: Cell) => { const at = c.columnSequence, span = c.colSpan ?? 1; return Number.isInteger(at) && Number.isInteger(span) && at >= 1 && span >= 1 && at + span - 1 <= MAX_COLUMNS; };
  for (const c of cells.slice(0, MAX_CELLS).filter(fits)) {
    width = Math.max(width, c.columnSequence + (c.colSpan ?? 1) - 1);
    if (c.cellGroupName === "Header") { const r = head.get(c.rowSequence) ?? []; for (let k = 0; k < (c.colSpan ?? 1); k++) r[c.columnSequence - 1 + k] = fa(String(c.value ?? "")); head.set(c.rowSequence, r); }
    else { const r = body.get(c.rowSequence) ?? new Map(); r.set(c.columnSequence, c.value); body.set(c.rowSequence, r); }
  }
  const rows = [...body.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => {
    const vals = Array.from({ length: width - 1 }, (_, k) => num(r.get(k + 2)));
    return { label: fa(String(r.get(1) ?? "")), values: vals };
  }).filter((r) => r.label || r.values.some((v) => v !== null && v !== 0));
  return { head: [...head.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => Array.from({ length: width }, (_, k) => r[k] ?? "")), rows };
}
export function sheetGrid(d: Datasource, alias?: RegExp): Grid | null {
  for (const s of d.sheets) for (const t of s.tables) if (!alias || alias.test(t.aliasName ?? "")) return toGrid(t.cells);
  return null;
}

const norm = (s: string) => fa(s).replace(/[\s‌‏()]/g, "");
/** First body row whose label matches, first value column (the current period). */
export function line(g: Grid | null, ...labels: RegExp[]): number | null {
  if (!g) return null;
  for (const re of labels) { const r = g.rows.find((x) => re.test(norm(x.label))); const v = r?.values[0]; if (typeof v === "number") return v; }
  return null;
}

export type Statements = { title: string; period: string; months: number; audited: boolean; income: Grid | null; balance: Grid | null; cashflow: Grid | null; /** Jalali publish date of the letter, yyyy/mm/dd */ published?: string; consolidated?: boolean };
/** The lines of a statement that do not depend on the share price, in toman (EPS in toman per share). Stored per stock for the screener. */
export type FsLines = { period: string; months: number; audited: boolean; revenue: number | null; grossProfit: number | null; operatingProfit: number | null; netProfit: number | null; eps: number | null;
  assets: number | null; equity: number | null; liabilities: number | null; operatingCashFlow: number | null };
export function fsLines(s: Statements): FsLines {
  const toToman = (mr: number | null) => (mr == null ? null : mr * 1e5); // million rial → toman
  const eps = line(s.income, /^سودزیانپایههرسهم$/, /^سودپایههرسهم/);
  return {
    period: s.period, months: s.months || 12, audited: s.audited,
    revenue: toToman(line(s.income, /^درآمدهایعملیاتی$/, /^فروش/, /^درآمدهایعملیاتی/)), grossProfit: toToman(line(s.income, /^سودزیانناخالص$/, /^سودناخالص/)),
    operatingProfit: toToman(line(s.income, /^سودزیانعملیاتی$/, /^سودعملیاتی/)), netProfit: toToman(line(s.income, /^سودزیانخالص$/, /^سودخالص$/)), eps: eps == null ? null : eps / 10,
    assets: toToman(line(s.balance, /^جمعداراییها$/)), equity: toToman(line(s.balance, /^جمعحقوقمالکانه$/, /^جمعحقوقصاحبانسهام$/)), liabilities: toToman(line(s.balance, /^جمعبدهیها$/)),
    operatingCashFlow: toToman(line(s.cashflow, /^جریانخالصورودخروجنقدناشیازفعالیتهایعملیاتی/, /^نقدحاصلازعملیات/)),
  };
}
/**
 * Ratios from stored lines and a price (toman) × number of shares. Profit and sales of a part-year statement are
 * annualised from its months (a simple, stated assumption); equity and assets are the end-of-period balances.
 * Negative equity gives no P/B, ROE or debt ratio: the numbers would read as cheap or profitable when they are neither.
 */
export function fsRatios(f: Pick<FsLines, "months" | "revenue" | "grossProfit" | "operatingProfit" | "netProfit" | "assets" | "equity" | "liabilities">, price: number, shares: number) {
  const annual = 12 / (f.months || 12); const cap = price * shares; // toman
  const pct = (a: number | null, b: number | null) => (a != null && b ? (a / b) * 100 : null);
  const eq = f.equity != null && f.equity > 0 ? f.equity : null;
  return {
    grossMargin: pct(f.grossProfit, f.revenue), operatingMargin: pct(f.operatingProfit, f.revenue), netMargin: pct(f.netProfit, f.revenue),
    roe: f.netProfit != null && eq ? (f.netProfit * annual / eq) * 100 : null, roa: f.netProfit != null && f.assets ? (f.netProfit * annual / f.assets) * 100 : null,
    debtToEquity: f.liabilities != null && eq ? f.liabilities / eq : null,
    pe: f.netProfit && f.netProfit > 0 && cap ? cap / (f.netProfit * annual) : null, ps: f.revenue && f.revenue > 0 && cap ? cap / (f.revenue * annual) : null, pb: eq && cap ? cap / eq : null,
  };
}
/** Key lines (toman; published in million rial) and ratios. Price in toman; EPS in rial as published → converted. */
export function keyFigures(s: Statements, price: number, shares: number) {
  const { period: _p, months: _m, audited: _a, ...lines } = fsLines(s);
  // trailing figures annualised from the period (a simple, stated assumption)
  return { ...lines, ...fsRatios({ ...lines, months: s.months }, price, shares), annualisedFrom: s.months };
}

/** Monthly sales (million rial) from a ن-۳۰ report: the "جمع" row, column under the one-month header, "مبلغ فروش". */
export function monthlySales(d: Datasource): { period: string; sales: number; ytd: number | null; ytdLastYear: number | null } | null {
  const t = d.sheets.flatMap((s) => s.tables).find((x) => /ProductionAndSales|Sales/i.test(x.aliasName ?? "")); if (!t) return null;
  const g = toGrid(t.cells); if (g.head.length < 2) return null;
  const [top, sub] = g.head; const total = [...g.rows].reverse().find((r) => /^جمع$/.test(norm(r.label)));
  if (!total) return null;
  const col = (pred: (h: string) => boolean) => sub.findIndex((h, k) => /مبلغفروش/.test(norm(h)) && pred(top[k] ?? ""));
  const m = col((h) => /یکماهه/.test(norm(h)));
  const ytdCols = sub.map((h, k) => (/مبلغفروش/.test(norm(h)) && /ازابتدایسال/.test(norm(top[k] ?? "")) && !/اصلاح/.test(top[k] ?? "") ? k : -1)).filter((k) => k > m);
  const v = (k: number) => { const x = k >= 1 ? total.values[k - 1] : null; return typeof x === "number" ? x : null; };
  const sales = v(m); if (sales == null) return null;
  return { period: d.periodEndToDate ?? "", sales, ytd: v(ytdCols[0] ?? -1), ytdLastYear: v(ytdCols[1] ?? -1) };
}

/** Two-stage DCF on owner earnings (toman): grow `g1`% for `years`, then terminal growth `g2`%, discounted at `r`%. */
export function dcf(base: number, g1: number, years: number, g2: number, r: number) {
  if (r <= g2) return null;
  let pv = 0, cf = base;
  for (let t = 1; t <= years; t++) { cf *= 1 + g1 / 100; pv += cf / Math.pow(1 + r / 100, t); }
  const tv = (cf * (1 + g2 / 100)) / ((r - g2) / 100);
  return pv + tv / Math.pow(1 + r / 100, years);
}
