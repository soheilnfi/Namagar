import { syncInstruments } from "../market/instrumentsServer";
import { INSTRUMENTS } from "../market/instruments";
import { getSeries } from "../market/registry";
import { computeMetrics, tseMetrics, type Metrics } from "./eval";
import { watch, queueOf } from "../tse/server";
import { snapshots } from "../alerts/snapshot";
import { GOLD_ITEMS } from "../market/gold";

// Metrics are computed on the server for the whole universe (spec §6: no bulk data to the browser).
export type Row = { symbol: string; nameFa: string; market: string; m: Metrics; board?: string };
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
      return { symbol: i.symbol, nameFa: i.nameFa, market: i.market, m };
    }));
    // every traded TSE stock, from the snapshot; the curated few keep their candle metrics too
    const snap = await watch().catch(() => null);
    if (snap) {
      const byCode = new Map(rows.map((r) => [INSTRUMENTS.find((i) => i.symbol === r.symbol)?.sources.find((x) => x.provider === "tsetmc")?.ticker, r]));
      for (const s of snap.rows) {
        if (s.kind !== "stock" || !s.trades) continue;
        const m = tseMetrics({ ...s, queue: queueOf(s) }); const hit = byCode.get(s.insCode);
        if (hit) Object.assign(hit.m, { ...m, price: hit.m.price ?? m.price, chg1d: hit.m.chg1d ?? m.chg1d });
        else rows.push({ symbol: `TSE_${s.insCode}`, nameFa: `${s.symbol} — ${s.name}`, market: "stock", m, board: `/symbol/${s.insCode}` });
      }
    }
    cache = { at: Date.now(), rows }; building = null; return rows;
  })();
  return building;
}
