import type { Candle, Provider } from "../types";
import { aggregate } from "./nobitex";

// Tehran Stock Exchange end-of-day bars (adjusted is not applied here).
// tsetmc only answers from Iranian IPs; untested outside Iran.
type Row = { dEven: number; priceFirst: number; priceMax: number; priceMin: number; pClosing: number; qTotTran5J: number };
export function parseTsetmc(rows: Row[]): Candle[] {
  return rows
    .map((r) => {
      const s = String(r.dEven);
      return { t: Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 1000, o: r.priceFirst, h: r.priceMax, l: r.priceMin, c: r.pClosing, v: r.qTotTran5J };
    })
    .filter((c) => c.c > 0)
    .sort((a, b) => a.t - b.t);
}

export const tsetmc: Provider = {
  id: "tsetmc",
  async candles(insCode, tf, limit) {
    if (tf !== "1D" && tf !== "1W") throw new Error("tsetmc: daily only");
    const base = process.env.TSETMC_API || "https://cdn.tsetmc.com";
    const n = Math.min(tf === "1W" ? limit * 6 : limit, 2000);
    const r = await fetch(`${base}/api/ClosingPrice/GetClosingPriceDailyList/${encodeURIComponent(insCode)}/${n}`, {
      signal: AbortSignal.timeout(10000), cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (Namagar)" },
    });
    if (!r.ok) throw new Error(`tsetmc ${r.status}`);
    const j = (await r.json()) as { closingPriceDaily: Row[] };
    // prices in rial → toman
    let c = parseTsetmc(j.closingPriceDaily || []).map((k) => ({ ...k, o: k.o / 10, h: k.h / 10, l: k.l / 10, c: k.c / 10 }));
    if (tf === "1W") c = aggregate(c, 604800);
    return c.slice(-limit);
  },
};
