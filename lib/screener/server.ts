import { syncInstruments } from "../market/instrumentsServer";
import { INSTRUMENTS } from "../market/instruments";
import { getSeries } from "../market/registry";
import { computeMetrics, tseMetrics, fundMetrics, matches, countConds, type Metrics, type Group } from "./eval";
import { compileFilter, countCompares, passes, tseVars, candleVars, type Node } from "./code";
import { watch, queueOf } from "../tse/server";
import { snapshots } from "../alerts/snapshot";
import { GOLD_ITEMS } from "../market/gold";
import type { Candle } from "../market/types";
import { loadDay, forwardReturns, type DayRow } from "../tse/archive";
import { tseNames } from "../market/instruments";
import { latestLines, type StoredLines } from "../tse/fundStore";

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
      // statement lines collected from Codal; an empty table (collector not run yet) simply adds no metric
      const fund = await latestLines().catch(() => new Map<string, StoredLines>()); const today = Math.floor(Date.now() / 1000);
      const byCode = new Map(rows.map((r) => [INSTRUMENTS.find((i) => i.symbol === r.symbol)?.sources.find((x) => x.provider === "tsetmc")?.ticker, r]));
      for (const s of snap.rows) {
        if (s.kind !== "stock" || !s.trades) continue;
        const m = tseMetrics({ ...s, queue: queueOf(s) }); const hit = byCode.get(s.insCode);
        const f = fund.get(s.insCode); if (f) Object.assign(m, fundMetrics(f, s.close || s.last, s.shares, today));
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
 * Historical run (spec §6): the filter as of a past day, and how the matches did N days later.
 * Symbols with candle history are tested on their daily candles. Tehran stocks are tested on the archived board of
 * that day (tse_daily: queue, individual money, P/E as they were), for every day the archive reaches.
 */
export async function historical(f: Compiled, dateSec: number, horizons: number[]) {
  await syncInstruments();
  const out: { symbol: string; nameFa: string; market: string; m: Metrics; fwd: (number | null)[]; board?: string }[] = [];
  let tested = 0;
  const arch = await loadDay(new Date(dateSec * 1000).toISOString().slice(0, 10)).catch(() => null);
  const boardOf = new Map((arch?.rows ?? []).map((r) => [r.insCode, r])); const used = new Set<string>();
  // only statements already published on that day, priced with that day's close
  const fund = arch ? await latestLines(arch.date).catch(() => new Map<string, StoredLines>()) : new Map<string, StoredLines>(); const archSec = arch ? Date.parse(`${arch.date}T00:00:00Z`) / 1000 : dateSec;
  const boardM = (r: DayRow) => { const m = tseMetrics(r); if (!r.queueKnown) delete m.queue; const f = fund.get(r.insCode); if (f) Object.assign(m, fundMetrics(f, r.close, r.shares, archSec)); return m; };
  await Promise.all(INSTRUMENTS.map(async (i) => {
    const s = await getSeries(i.symbol, "1D", 1500).catch(() => null); if (!s?.candles.length) return;
    const c: Candle[] = s.candles; let k = -1; for (let j = c.length - 1; j >= 0; j--) if (c[j].t <= dateSec) { k = j; break; }
    if (k < 30) return; tested++;
    const past = c.slice(0, k + 1); const m = computeMetrics(past); const v = candleVars(past);
    const code = i.sources.find((x) => x.provider === "tsetmc")?.ticker; const b = code ? boardOf.get(code) : undefined;
    if (b) { used.add(b.insCode); Object.assign(m, { ...boardM(b), price: m.price, chg1d: m.chg1d }); Object.assign(v, tseVars(b)); }
    if (!rowMatches(f, { market: i.market, m, v })) return;
    out.push({ symbol: i.symbol, nameFa: i.nameFa, market: i.market, m, fwd: horizons.map((h) => (c[k + h] ? ((c[k + h].c - c[k].c) / c[k].c) * 100 : null)) });
  }));
  if (arch) {
    const fwd = await forwardReturns(arch.date, horizons).catch(() => new Map<string, (number | null)[]>());
    for (const r of arch.rows) {
      if (used.has(r.insCode) || !r.trades) continue; tested++;
      const m = boardM(r); if (!rowMatches(f, { market: "stock", m, v: tseVars(r) })) continue;
      out.push({ symbol: `TSE_${r.insCode}`, nameFa: tseNames.get(r.insCode) ?? r.symbol, market: "stock", m, board: `/symbol/${r.insCode}`, fwd: fwd.get(r.insCode) ?? horizons.map(() => null) });
    }
  }
  const stats = horizons.map((h, j) => { const xs = out.map((r) => r.fwd[j]).filter((x): x is number => x != null); return { h, n: xs.length, avg: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null, win: xs.length ? (xs.filter((x) => x > 0).length / xs.length) * 100 : null }; });
  return { rows: out, stats, tested, boardDay: arch?.date ?? null };
}
