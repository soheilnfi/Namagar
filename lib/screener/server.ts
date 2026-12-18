import { INSTRUMENTS } from "../market/instruments";
import { getSeries } from "../market/registry";
import { computeMetrics, type Metrics } from "./eval";
import { snapshots } from "../alerts/snapshot";
import { GOLD_ITEMS } from "../market/gold";

// Metrics are computed on the server for the whole universe (spec §6: no bulk data to the browser).
export type Row = { symbol: string; nameFa: string; market: string; m: Metrics };
let cache: { at: number; rows: Row[] } | null = null;
let building: Promise<Row[]> | null = null;
export async function universe(): Promise<Row[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.rows;
  building ??= (async () => {
    const gold = await snapshots(GOLD_ITEMS.map((g) => g.symbol)).catch(() => new Map());
    const rows: Row[] = await Promise.all(INSTRUMENTS.map(async (i) => {
      const s = await getSeries(i.symbol, "1D", 400).catch(() => null);
      const m = s ? computeMetrics(s.candles) : {};
      const b = gold.get(i.symbol)?.bubblePct; if (b != null) m.bubble = b;
      return { symbol: i.symbol, nameFa: i.nameFa, market: i.market, m };
    }));
    cache = { at: Date.now(), rows }; building = null; return rows;
  })();
  return building;
}
