// Stored statement lines of Tehran stocks (table tse_fundamentals, filled by scripts/tse-fundamentals).
import { db } from "../server/db";
import { fsLines, type FsLines, type Statements } from "./fundamental";
import { jalaliToGregorian } from "./jalali";

export type StoredLines = FsLines & { periodEnd: string; published: string | null };
/** "1405/06/31" → "2026-09-22"; null when the text is not a date. */
export function jalaliDay(s: string | null | undefined): string | null {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(s ?? ""); if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]]; if (y < 1300 || y > 1500 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return jalaliToGregorian(y, mo, d).toISOString().slice(0, 10);
}
/** A statement is worth keeping when it has an end date and at least one of the lines the ratios are built from. */
export function storable(s: Statements): (FsLines & { periodEnd: string; published: string | null }) | null {
  const f = fsLines(s); const periodEnd = jalaliDay(f.period); if (!periodEnd) return null;
  if (f.revenue == null && f.netProfit == null && f.equity == null) return null;
  return { ...f, periodEnd, published: jalaliDay(s.published) };
}
export async function saveStatement(insCode: string, symbol: string, s: Statements & { url?: string }): Promise<boolean> {
  const f = storable(s); if (!f) return false;
  await db.query(
    `INSERT INTO tse_fundamentals(ins_code, period, months, period_end, published, symbol, audited, consolidated, revenue, gross_profit, operating_profit, net_profit, eps, assets, equity, liabilities, cfo, url, fetched_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,now())
     ON CONFLICT (ins_code, period, months) DO UPDATE SET published=COALESCE(tse_fundamentals.published, EXCLUDED.published), symbol=EXCLUDED.symbol, audited=EXCLUDED.audited, consolidated=EXCLUDED.consolidated,
       revenue=EXCLUDED.revenue, gross_profit=EXCLUDED.gross_profit, operating_profit=EXCLUDED.operating_profit, net_profit=EXCLUDED.net_profit, eps=EXCLUDED.eps,
       assets=EXCLUDED.assets, equity=EXCLUDED.equity, liabilities=EXCLUDED.liabilities, cfo=EXCLUDED.cfo, url=EXCLUDED.url, fetched_at=now()`,
    [insCode, f.period, f.months, f.periodEnd, f.published, symbol, f.audited, !!s.consolidated, f.revenue, f.grossProfit, f.operatingProfit, f.netProfit, f.eps, f.assets, f.equity, f.liabilities, f.operatingCashFlow, s.url ?? null]);
  return true;
}
const n = (v: unknown) => (v == null ? null : Number(v));
const row = (r: Record<string, unknown>): [string, StoredLines] => [String(r.ins_code), {
  period: String(r.period), months: Number(r.months), audited: !!r.audited, periodEnd: String(r.period_end), published: r.published ? String(r.published) : null,
  revenue: n(r.revenue), grossProfit: n(r.gross_profit), operatingProfit: n(r.operating_profit), netProfit: n(r.net_profit), eps: n(r.eps),
  assets: n(r.assets), equity: n(r.equity), liabilities: n(r.liabilities), operatingCashFlow: n(r.cfo) }];
const COLS = "ins_code, period, months, period_end::text AS period_end, published::text AS published, audited, revenue, gross_profit, operating_profit, net_profit, eps, assets, equity, liabilities, cfo";
/**
 * The latest statement of every stock. With `asOf` (yyyy-mm-dd): the latest one that had been published by that day,
 * so a past day is never tested with figures nobody had seen yet; statements without a known publish date are left out.
 */
export async function latestLines(asOf?: string): Promise<Map<string, StoredLines>> {
  const r = asOf
    ? await db.query(`SELECT DISTINCT ON (ins_code) ${COLS} FROM tse_fundamentals WHERE published IS NOT NULL AND published <= $1 ORDER BY ins_code, period_end DESC, months DESC`, [asOf])
    : await db.query(`SELECT DISTINCT ON (ins_code) ${COLS} FROM tse_fundamentals ORDER BY ins_code, period_end DESC, months DESC`);
  return new Map(r.rows.map(row));
}
