// Stored side of the crypto derivatives figures (tables filled by scripts/crypto-collect).
import { db } from "./db";

export type LiqPoint = { t: number; long: number; short: number };
/** Liquidations summed into buckets of `step` seconds, oldest first. */
export async function liqSeries(ticker: string, step: number, since: number): Promise<LiqPoint[]> {
  const r = await db.query(
    `SELECT (floor(extract(epoch FROM t) / $2) * $2)::bigint AS b, sum(long_usd)::float8 AS l, sum(short_usd)::float8 AS s
     FROM crypto_liq WHERE symbol = $1 AND t >= to_timestamp($3) GROUP BY 1 ORDER BY 1`, [ticker, step, since]).catch(() => ({ rows: [] }));
  return r.rows.map((x) => ({ t: Number(x.b), long: x.l, short: x.s }));
}
/** Last 24 hours per ticker, and when collection started (so a short history is not read as a quiet market). */
export async function liq24h(): Promise<{ by: Map<string, { long: number; short: number; max: number }>; since: number | null }> {
  const [a, b] = await Promise.all([
    db.query(`SELECT symbol, sum(long_usd)::float8 AS l, sum(short_usd)::float8 AS s, max(max_usd)::float8 AS m FROM crypto_liq WHERE t > now() - interval '24 hours' GROUP BY 1`).catch(() => ({ rows: [] })),
    db.query(`SELECT extract(epoch FROM min(t))::bigint AS t FROM crypto_deriv`).catch(() => ({ rows: [] })),
  ]);
  return { by: new Map(a.rows.map((x) => [x.symbol as string, { long: x.l, short: x.s, max: x.m }])), since: b.rows[0]?.t ? Number(b.rows[0].t) : null };
}
/** Daily open interest (USD) from our own archive, for days older than the exchange still serves. */
export async function oiArchiveDaily(ticker: string): Promise<{ t: number; usd: number; oi: number }[]> {
  const r = await db.query(
    `SELECT DISTINCT ON (date_trunc('day', t)) extract(epoch FROM date_trunc('day', t))::bigint AS d, oi_usd::float8 AS usd, oi::float8 AS oi
     FROM crypto_deriv WHERE symbol = $1 AND oi_usd IS NOT NULL ORDER BY date_trunc('day', t), t`, [ticker]).catch(() => ({ rows: [] }));
  return r.rows.map((x) => ({ t: Number(x.d), usd: x.usd, oi: x.oi }));
}
