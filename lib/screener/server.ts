import { syncInstruments } from "../market/instrumentsServer";
import { INSTRUMENTS } from "../market/instruments";
import { getSeries } from "../market/registry";
import { computeMetrics, tseMetrics, matches, countConds, type Metrics, type Group } from "./eval";
import { compileFilter, countCompares, passes, tseVars, candleVars, type Node } from "./code";
import { watch, queueOf } from "../tse/server";
import { snapshots } from "../alerts/snapshot";
import { GOLD_ITEMS } from "../market/gold";
import type { Candle } from "../market/types";

// Metrics are computed on the server for the whole universe (spec §6: no bulk data to the browser).
// `v` holds the raw variables for code filters and never leaves the server.
export type Row = { symbol: string; nameFa: string; market: string; m: Metrics; board?: string; v: Record<string, number | undefined> };
let cache: { at: number; rows: Row[] } | null = null;
let building: Promise<Row[]> | null = null;
export async function universe(): Promise<Row[]> {
  await syncInstruments();
  if (cache && Date.now() - cache.at < 60_000) return cache.rows;
  building ??= (async () => {
    const gold = await snapshots(GOLD_ITEMS.map((g) => g.symbol)).catch(() => new Map());
    const rows: Row[] = await Promise.all(INSTRUMENTS.map(async (i) => {
      const s = await getSeries(i.symbol, "1D", 400).catch(() => null);
      const m = s ? computeMetrics(s.candles) : {};
      const b = gold.get(i.symbol)?.bubblePct; if (b != null) m.bubble = b;
      return { symbol: i.symbol, nameFa: i.nameFa, market: i.market, m, v: s ? candleVars(s.candles) : {} };
    }));
    // every traded TSE stock, from the snapshot; the curated few keep their candle metrics too
    const snap = await watch().catch(() => null);
    if (snap) {
      const byCode = new Map(rows.map((r) => [INSTRUMENTS.find((i) => i.symbol === r.symbol)?.sources.find((x) => x.provider === "tsetmc")?.ticker, r]));
      for (const s of snap.rows) {
        if (s.kind !== "stock" || !s.trades) continue;
        const m = tseMetrics({ ...s, queue: queueOf(s) }); const hit = byCode.get(s.insCode);
        if (hit) { Object.assign(hit.m, { ...m, price: hit.m.price ?? m.price, chg1d: hit.m.chg1d ?? m.chg1d }); Object.assign(hit.v, tseVars(s)); }
        else rows.push({ symbol: `TSE_${s.insCode}`, nameFa: `${s.symbol} — ${s.name}`, market: "stock", m, board: `/symbol/${s.insCode}`, v: tseVars(s) });
      }
    }
    cache = { at: Date.now(), rows }; building = null; return rows;
  })();
  return building;
}

export type Definition = { group: Group; markets: string[]; code?: string };
export type Compiled = { def: Definition; code: Node | null; conditions: number };
/** Validate and compile a filter definition. Throws an Error with a Persian message. */
export function prepare(def: Definition): Compiled {
  const code = def.code?.trim() ? compileFilter(def.code) : null;
  const c1 = countConds(def.group); if (c1 === Infinity) throw new Error("حداکثر ۳ سطح گروه‌بندی مجاز است");
  return { def, code, conditions: c1 + (code ? countCompares(code) : 0) };
}
export function rowMatches(f: Compiled, r: Pick<Row, "market" | "m" | "v">) {
  if (f.def.markets.length && !f.def.markets.includes(r.market)) return false;
  if (!Object.keys(r.m).length) return false;
  if (f.def.group.items.length && !matches(f.def.group, r.m)) return false;
  if (f.code && !passes(f.code, { ...r.m, ...r.v })) return false;
  return true;
}
export async function run(f: Compiled) { return (await universe()).filter((r) => rowMatches(f, r)); }

/**
 * Historical run (spec §6): the filter as of a past day on daily candles, and how the matches did N days later.
 * Only symbols with candle history take part; board data (queues, individual money, P/E) for past days is not archived.
 */
export async function historical(f: Compiled, dateSec: number, horizons: number[]) {
  await syncInstruments();
  const out: { symbol: string; nameFa: string; market: string; m: Metrics; fwd: (number | null)[] }[] = [];
  let tested = 0;
  await Promise.all(INSTRUMENTS.map(async (i) => {
    const s = await getSeries(i.symbol, "1D", 1500).catch(() => null); if (!s?.candles.length) return;
    const c: Candle[] = s.candles; let k = -1; for (let j = c.length - 1; j >= 0; j--) if (c[j].t <= dateSec) { k = j; break; }
    if (k < 30) return; tested++;
    const past = c.slice(0, k + 1); const m = computeMetrics(past);
    if (!rowMatches(f, { market: i.market, m, v: candleVars(past) })) return;
    out.push({ symbol: i.symbol, nameFa: i.nameFa, market: i.market, m, fwd: horizons.map((h) => (c[k + h] ? ((c[k + h].c - c[k].c) / c[k].c) * 100 : null)) });
  }));
  const stats = horizons.map((h, j) => { const xs = out.map((r) => r.fwd[j]).filter((x): x is number => x != null); return { h, n: xs.length, avg: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null, win: xs.length ? (xs.filter((x) => x > 0).length / xs.length) * 100 : null }; });
  return { rows: out, stats, tested };
}
