import type { Candle, Provider } from "../types";
import { aggregate } from "./nobitex";
import { parseAdjust, applyAdjust, type Adjust } from "../../tse/extra";

// Tehran Stock Exchange end-of-day bars, back-adjusted for dividends and capital increases
// (tsetmc's own adjustment list), the way Iranian charting tools show them by default.
// tsetmc only answers from Iranian IPs; untested outside Iran.
type Row = { dEven: number; priceFirst: number; priceMax: number; priceMin: number; pClosing: number; qTotTran5J: number };
export function parseTsetmc(rows: Row[]): Candle[] {
  return rows
    .map((r) => {
      const s = String(r.dEven);
      // a day with no trade yet (today before the open, or a halted symbol) comes with zero open/high/low: no bar for it
      const o = r.priceFirst > 0 ? r.priceFirst : r.pClosing;
      return { t: Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 1000, o, h: Math.max(r.priceMax, o, r.pClosing), l: Math.min(r.priceMin, o, r.pClosing), c: r.pClosing, v: r.qTotTran5J };
    })
    .filter((c) => c.c > 0 && c.l > 0)
    .sort((a, b) => a.t - b.t);
}

const adjCache = new Map<string, { at: number; v: Adjust[] }>();
export async function adjustments(base: string, insCode: string): Promise<Adjust[]> {
  const h = adjCache.get(insCode); if (h && Date.now() - h.at < 6 * 3600_000) return h.v;
  const r = await fetch(`${base}/api/ClosingPrice/GetPriceAdjustList/${encodeURIComponent(insCode)}`, { signal: AbortSignal.timeout(10000), cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (Namagar)" } });
  if (!r.ok) throw new Error(`tsetmc adjust ${r.status}`);
  const v = parseAdjust(await r.json()); if (adjCache.size > 2000) adjCache.clear(); adjCache.set(insCode, { at: Date.now(), v }); return v;
}

export const tsetmc: Provider = {
  id: "tsetmc",
  async candles(insCode, tf, limit) {
    if (tf !== "1D" && tf !== "1W" && tf !== "1M") throw new Error("tsetmc: daily only");
    const base = process.env.TSETMC_API || "https://cdn.tsetmc.com";
    const n = Math.min(tf === "1W" ? limit * 6 : tf === "1M" ? limit * 26 : limit, 2000);
    const r = await fetch(`${base}/api/ClosingPrice/GetClosingPriceDailyList/${encodeURIComponent(insCode)}/${n}`, {
      signal: AbortSignal.timeout(10000), cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (Namagar)" },
    });
    if (!r.ok) throw new Error(`tsetmc ${r.status}`);
    const j = (await r.json()) as { closingPriceDaily: Row[] };
    // prices in rial → toman
    // an unreachable adjustment list leaves bars unadjusted rather than failing the chart
    const adj = await adjustments(base, insCode).catch(() => []);
    let c = applyAdjust(parseTsetmc(j.closingPriceDaily || []), adj).map((k) => ({ ...k, o: k.o / 10, h: k.h / 10, l: k.l / 10, c: k.c / 10 }));
    if (tf === "1W") c = aggregate(c, 604800);
    if (tf === "1M") c = aggregate(c, 2592000);
    return c.slice(-limit);
  },
};
