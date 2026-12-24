// Permanent daily archive of the board (table tse_daily): what each stock looked like at the end of every trading
// day — prices, traded value, the individual/institutional split and the queue. Written by scripts/tse-collect,
// read by the historical screener, market breadth and sector rotation.
import { db } from "../server/db";
import type { Level } from "./parse";
import { flow } from "./parse";

/** One stock on one day, in the shape the screener's board metrics and code-filter variables are built from. */
export type DayRow = {
  insCode: string; date: string; symbol: string; sector: string;
  first: number; high: number; low: number; last: number; close: number; yesterday: number; maxAllowed: number; minAllowed: number;
  volume: number; value: number; trades: number; shares: number; marketCap: number; eps: number | null; pe: number | null; lastPct: number; closePct: number;
  buyIVol: number; buyNVol: number; sellIVol: number; sellNVol: number; buyICount: number; buyNCount: number; sellICount: number; sellNCount: number;
  queue: "buy" | "sell" | null; queueKnown: boolean; levels: Level[];
  netIndividual: number; buyerPower: number | null; individualBuyShare: number;
};
type Live = Omit<DayRow, "date" | "queue" | "queueKnown" | "netIndividual" | "buyerPower" | "individualBuyShare" | "marketCap" | "lastPct" | "closePct">;

/** Trading day in Tehran (UTC+3:30, no daylight saving since 2022) as YYYY-MM-DD. */
export const tehranDay = (d = new Date()) => new Date(d.getTime() + 12_600_000).toISOString().slice(0, 10);

const lv = (l: Level) => [l.bidQty, l.bidCount, l.bid, l.ask, l.askCount, l.askQty];
/** Upsert rows of `day` (or each row's own day). A live row replaces whatever was there; a backfilled one never replaces a live row. */
export async function saveDaily(rows: (Live & { queue: "buy" | "sell" | null; day?: string })[], day: string, src: "live" | "backfill" = "live") {
  if (!rows.length) return 0;
  const col = <K extends keyof Live>(k: K) => rows.map((r) => r[k]);
  const q = rows.map((r) => (src === "backfill" ? null : r.queue === "buy" ? 1 : r.queue === "sell" ? -1 : 0));
  const res = await db.query(
    `INSERT INTO tse_daily(ins_code,d,symbol,sector,first,high,low,last,close,yesterday,max_allowed,min_allowed,volume,value,trades,shares,eps,pe,
       buy_i_vol,buy_n_vol,sell_i_vol,sell_n_vol,buy_i_count,buy_n_count,sell_i_count,sell_n_count,queue,levels,src)
     SELECT *, $28::text FROM unnest($1::text[],$2::date[],$3::text[],$4::text[],$5::numeric[],$6::numeric[],$7::numeric[],$8::numeric[],$9::numeric[],$10::numeric[],$11::numeric[],$12::numeric[],
       $13::bigint[],$14::numeric[],$15::int[],$16::bigint[],$17::numeric[],$18::numeric[],$19::bigint[],$20::bigint[],$21::bigint[],$22::bigint[],$23::int[],$24::int[],$25::int[],$26::int[],$27::smallint[],$29::jsonb[])
     ON CONFLICT (ins_code,d) DO ${src === "backfill" ? "NOTHING" : `UPDATE SET symbol=EXCLUDED.symbol, sector=EXCLUDED.sector, first=EXCLUDED.first, high=EXCLUDED.high, low=EXCLUDED.low, last=EXCLUDED.last,
       close=EXCLUDED.close, yesterday=EXCLUDED.yesterday, max_allowed=EXCLUDED.max_allowed, min_allowed=EXCLUDED.min_allowed, volume=EXCLUDED.volume, value=EXCLUDED.value, trades=EXCLUDED.trades,
       shares=EXCLUDED.shares, eps=EXCLUDED.eps, pe=EXCLUDED.pe, buy_i_vol=EXCLUDED.buy_i_vol, buy_n_vol=EXCLUDED.buy_n_vol, sell_i_vol=EXCLUDED.sell_i_vol, sell_n_vol=EXCLUDED.sell_n_vol,
       buy_i_count=EXCLUDED.buy_i_count, buy_n_count=EXCLUDED.buy_n_count, sell_i_count=EXCLUDED.sell_i_count, sell_n_count=EXCLUDED.sell_n_count, queue=EXCLUDED.queue, levels=EXCLUDED.levels, src='live'`}`,
    [col("insCode"), rows.map((r) => r.day ?? day), col("symbol"), col("sector"), col("first"), col("high"), col("low"), col("last"), col("close"), col("yesterday"), col("maxAllowed"), col("minAllowed"),
      col("volume"), col("value"), col("trades"), col("shares"), col("eps"), col("pe"), col("buyIVol"), col("buyNVol"), col("sellIVol"), col("sellNVol"),
      col("buyICount"), col("buyNCount"), col("sellICount"), col("sellNCount"), q, src, rows.map((r) => JSON.stringify(r.levels.slice(0, 3).map(lv)))]);
  return res.rowCount ?? 0;
}

type Db = Record<string, string | number | null | number[][]> & { d: Date | string };
const num = (x: unknown) => (x == null ? 0 : Number(x));
const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
/** A stored row back in the board's shape, with the same derived money-flow figures the live board shows. */
export function fromDb(r: Db): DayRow {
  const close = num(r.close), yesterday = num(r.yesterday), last = num(r.last) || close;
  const c = { insCode: String(r.ins_code), buyIVol: num(r.buy_i_vol), buyNVol: num(r.buy_n_vol), sellIVol: num(r.sell_i_vol), sellNVol: num(r.sell_n_vol),
    buyICount: num(r.buy_i_count), buyNCount: num(r.buy_n_count), sellICount: num(r.sell_i_count), sellNCount: num(r.sell_n_count) };
  const levels: Level[] = ((r.levels as number[][] | null) ?? []).map((l) => ({ bidQty: l[0], bidCount: l[1], bid: l[2], ask: l[3], askCount: l[4], askQty: l[5] }));
  const date = r.d instanceof Date ? new Date(r.d.getTime() - r.d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : String(r.d).slice(0, 10);
  return {
    ...c, date, symbol: String(r.symbol), sector: String(r.sector ?? ""), first: num(r.first), high: num(r.high), low: num(r.low), last, close, yesterday,
    maxAllowed: num(r.max_allowed), minAllowed: num(r.min_allowed), volume: num(r.volume), value: num(r.value), trades: num(r.trades), shares: num(r.shares), marketCap: num(r.shares) * close,
    eps: r.eps == null ? null : Number(r.eps), pe: r.pe == null ? null : Number(r.pe), lastPct: pct(last, yesterday), closePct: pct(close, yesterday),
    queue: r.queue === 1 ? "buy" : r.queue === -1 ? "sell" : null, queueKnown: r.queue != null, levels, ...flow(c, close),
  };
}

/** The archived board of the last trading day on or before `day`; null when the archive does not reach that far back. */
export async function loadDay(day: string): Promise<{ date: string; rows: DayRow[] } | null> {
  const d = (await db.query("SELECT max(d)::text AS d FROM tse_daily WHERE d <= $1 AND d > $1::date - 10", [day])).rows[0]?.d as string | null;
  if (!d) return null;
  const rows = (await db.query("SELECT *, d::text AS d FROM tse_daily WHERE d = $1", [d])).rows.map(fromDb);
  return { date: d, rows };
}

/** Return of each stock over the next N trading days, from the chain of close ÷ reference price (so dividends and
 *  capital increases don't show up as losses). A stock with no row on a day (halted) simply skips that day. */
export async function forwardReturns(day: string, horizons: number[]): Promise<Map<string, (number | null)[]>> {
  const hMax = Math.max(...horizons);
  const days = (await db.query("SELECT DISTINCT d::text AS d FROM tse_daily WHERE d > $1 ORDER BY d LIMIT $2", [day, hMax])).rows.map((r) => r.d as string);
  const out = new Map<string, (number | null)[]>(); if (!days.length) return out;
  const rows = (await db.query("SELECT ins_code, d::text AS d, close, yesterday FROM tse_daily WHERE d > $1 AND d <= $2 AND yesterday > 0 ORDER BY d", [day, days[days.length - 1]])).rows as { ins_code: string; d: string; close: string; yesterday: string }[];
  const idx = new Map(days.map((d, i) => [d, i])); const chain = new Map<string, number[]>();
  for (const r of rows) { const a = chain.get(r.ins_code) ?? new Array(days.length).fill(1); a[idx.get(r.d)!] = Number(r.close) / Number(r.yesterday); chain.set(r.ins_code, a); }
  for (const [code, f] of chain) out.set(code, horizons.map((h) => (days.length >= h ? (chainReturn(f.slice(0, h)) - 1) * 100 : null)));
  return out;
}
export const chainReturn = (factors: number[]) => factors.reduce((a, f) => a * (f > 0 && Number.isFinite(f) ? f : 1), 1);

// ---------- market breadth ----------
export type BreadthDay = { d: string; n: number; up: number; down: number; buyQ: number | null; sellQ: number | null; value: number; netInd: number; above20: number | null; hi60: number | null; lo60: number | null };
/** Counts per trading day, oldest first. above20/hi60/lo60 need 20 and 60 archived days of a stock, and are null
 *  until at least half of the day's stocks have that much history (a figure from a few stocks would pass for the market).
 *  Averages, highs and lows are taken on a price adjusted by the chain of close ÷ reference price, so a dividend or
 *  a capital increase is not counted as a fall. Highs and lows are on a closing basis: the close is above (below)
 *  every close of the 60 trading days before it (by more than rounding: the adjusted price is a product of ratios,
 *  and a close exactly at the old extreme is not a new one). A stock locked in a queue without a trade still counts for the queues. */
export async function breadthDays(limit = 500): Promise<BreadthDay[]> {
  const r = await db.query(
    `WITH a AS (
       SELECT ins_code, d, close, yesterday, queue, value, (buy_i_vol - sell_i_vol) * close AS net,
         exp(sum(ln((close / yesterday)::float8)) OVER (PARTITION BY ins_code ORDER BY d)) AS adj
       FROM tse_daily WHERE (trades > 0 OR queue IN (1, -1)) AND close > 0 AND yesterday > 0
         AND d >= (SELECT min(d) FROM (SELECT DISTINCT d FROM tse_daily ORDER BY d DESC LIMIT $1 + 61) x)),
     w AS (
       SELECT a.*, avg(adj) OVER p20 AS ma20, count(*) OVER p20 AS n20, max(adj) OVER p60 AS h60, min(adj) OVER p60 AS l60, count(*) OVER p60 AS n60
       FROM a WINDOW p20 AS (PARTITION BY ins_code ORDER BY d ROWS 19 PRECEDING), p60 AS (PARTITION BY ins_code ORDER BY d ROWS BETWEEN 60 PRECEDING AND 1 PRECEDING))
     SELECT d::text AS d, count(*)::int AS n, count(*) FILTER (WHERE close > yesterday)::int AS up, count(*) FILTER (WHERE close < yesterday)::int AS down,
       CASE WHEN count(queue) > 0 THEN count(*) FILTER (WHERE queue = 1)::int END AS buyq, CASE WHEN count(queue) > 0 THEN count(*) FILTER (WHERE queue = -1)::int END AS sellq,
       sum(value)::float8 AS value, sum(net)::float8 AS net,
       CASE WHEN count(*) FILTER (WHERE n20 = 20) * 2 >= count(*) THEN (100.0 * count(*) FILTER (WHERE n20 = 20 AND adj > ma20 * (1 + 1e-9)) / count(*) FILTER (WHERE n20 = 20))::float8 END AS above20,
       CASE WHEN count(*) FILTER (WHERE n60 = 60) * 2 >= count(*) THEN count(*) FILTER (WHERE n60 = 60 AND adj > h60 * (1 + 1e-9))::int END AS hi60,
       CASE WHEN count(*) FILTER (WHERE n60 = 60) * 2 >= count(*) THEN count(*) FILTER (WHERE n60 = 60 AND adj < l60 * (1 - 1e-9))::int END AS lo60
     FROM w GROUP BY d ORDER BY d DESC LIMIT $1`, [limit]);
  return r.rows.reverse().map((x) => ({ d: x.d, n: x.n, up: x.up, down: x.down, buyQ: x.buyq, sellQ: x.sellq, value: x.value ?? 0, netInd: x.net ?? 0, above20: x.above20, hi60: x.hi60, lo60: x.lo60 }));
}
/** Days that hold most of the market. A day with only a handful of archived stocks (a partial backfill, a collector
 *  that died early) would read as a collapse of breadth, so it is left out: kept are days with at least `share`
 *  of the fullest day's stocks, and never fewer than `floor`. */
export function wellCovered<T extends { n: number }>(days: T[], share = 0.5, floor = 20): T[] {
  const top = days.reduce((m, x) => Math.max(m, x.n), 0); const min = Math.max(floor, top * share);
  return days.filter((x) => x.n >= min);
}
const emaOf = (v: number[], n: number) => { const k = 2 / (n + 1); let e = v[0] ?? 0; return v.map((x, i) => (e = i ? x * k + e * (1 - k) : x)); };
/** Advance/decline line, McClellan oscillator (EMA19 − EMA39 of net advances, ratio-adjusted: per thousand of the
 *  stocks that moved) and its summation index. The oscillator needs 39 days before its first value. */
export function breadthLines(days: Pick<BreadthDay, "up" | "down">[]) {
  const net = days.map((x) => x.up - x.down); let cum = 0; const adLine = net.map((x) => (cum += x));
  const ratio = days.map((x) => (x.up + x.down ? ((x.up - x.down) / (x.up + x.down)) * 1000 : 0));
  const e19 = emaOf(ratio, 19), e39 = emaOf(ratio, 39); const mcclellan = ratio.map((_, i) => (i < 38 ? NaN : e19[i] - e39[i]));
  let s = 0; const summation = mcclellan.map((x) => (Number.isNaN(x) ? NaN : (s += x)));
  return { net, adLine, mcclellan, summation };
}

// ---------- sectors ----------
type SecRow = { d: string; sector: string; chg: number | null; value: number | null; n?: number | null };
/** Daily change of each sector weighted by the market value its stocks started the day with, chained into an index that is 100 before the sector's first archived
 *  day, with the same for the whole market (`market`). Thinly archived days are left out (see wellCovered). */
export async function sectorIndex(limit = 400, share = 0.5, floor = 20): Promise<{ days: string[]; sectors: { sector: string; values: (number | null)[]; value: number; n: number }[]; market: (number | null)[]; dropped: number }> {
  const r = await db.query(
    `SELECT d::text AS d, sector, (sum((close - yesterday) * shares) / nullif(sum(yesterday * shares), 0))::float8 AS chg, sum(value)::float8 AS value, count(*)::int AS n
     FROM tse_daily WHERE trades > 0 AND yesterday > 0 AND close > 0 AND sector <> '' AND d >= (SELECT min(d) FROM (SELECT DISTINCT d FROM tse_daily ORDER BY d DESC LIMIT $1) x)
     GROUP BY GROUPING SETS ((d, sector), (d)) ORDER BY d`, [limit]);
  const rows = r.rows as (Omit<SecRow, "sector" | "n"> & { sector: string | null; n: number })[];
  const whole = rows.filter((x) => x.sector == null); const keep = new Set(wellCovered(whole, share, floor).map((x) => x.d));
  const s = chainSectors(rows.filter((x): x is typeof x & { sector: string } => x.sector != null && keep.has(x.d)));
  const m = chainSectors(whole.filter((x) => keep.has(x.d)).map((x) => ({ ...x, sector: "" })));
  return { ...s, market: m.sectors[0]?.values ?? [], dropped: whole.length - keep.size };
}
export function chainSectors(rows: SecRow[]) {
  const days = [...new Set(rows.map((x) => x.d))].sort(); const di = new Map(days.map((d, i) => [d, i]));
  const m = new Map<string, { values: (number | null)[]; level: number; value: number; n: number }>();
  for (const x of [...rows].sort((p, q) => p.d.localeCompare(q.d))) {
    const s = m.get(x.sector) ?? { values: new Array(days.length).fill(null), level: 100, value: 0, n: 0 }; m.set(x.sector, s);
    s.level *= 1 + (x.chg ?? 0); s.values[di.get(x.d)!] = s.level; if (x.d === days[days.length - 1]) { s.value = x.value ?? 0; s.n = x.n ?? 0; }
  }
  // a sector with no trade on a day keeps its last level
  for (const s of m.values()) { let lastV: number | null = null; s.values = s.values.map((v) => (v == null ? lastV : (lastV = v))); }
  return { days, sectors: [...m].map(([sector, s]) => ({ sector, values: s.values, value: s.value, n: s.n })) };
}

// ---------- backfill from the exchange's own per-symbol history ----------
type DailyRaw = { dEven: number; priceFirst: number; priceMax: number; priceMin: number; pClosing: number; pDrCotVal: number; priceYesterday: number; zTotTran: number; qTotTran5J: number; qTotCap: number };
type ClientRaw = Record<string, number | string>;
/** Past days of one stock from its daily price list and its individual/institutional history (both in rial).
 *  The book and the allowed range of past days are not published, so queue and levels stay empty. */
export function backfillRows(meta: { insCode: string; symbol: string; sector: string; shares: number }, daily: DailyRaw[], client: ClientRaw[]) {
  const ct = new Map(client.map((r) => [Number(r.recDate), r]));
  return daily.filter((r) => r.pClosing > 0 && r.zTotTran > 0).map((r) => {
    const c = ct.get(r.dEven); const s = String(r.dEven); const n = (k: string) => (c ? Number(c[k] ?? 0) : 0);
    return { ...meta, day: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`, first: r.priceFirst / 10, high: r.priceMax / 10, low: r.priceMin / 10, last: (r.pDrCotVal || r.pClosing) / 10, close: r.pClosing / 10, yesterday: r.priceYesterday / 10,
        maxAllowed: 0, minAllowed: 0, volume: r.qTotTran5J, value: r.qTotCap / 10, trades: r.zTotTran, eps: null, pe: null,
        buyIVol: n("buy_I_Volume"), buyNVol: n("buy_N_Volume"), sellIVol: n("sell_I_Volume"), sellNVol: n("sell_N_Volume"),
        buyICount: n("buy_I_Count") || n("buy_CountI"), buyNCount: n("buy_N_Count") || n("buy_CountN"), sellICount: n("sell_I_Count") || n("sell_CountI"), sellNCount: n("sell_N_Count") || n("sell_CountN"),
      levels: [] as Level[], queue: null };
  });
}
