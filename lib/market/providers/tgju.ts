import type { Candle, Provider } from "../types";
import { aggregate } from "./nobitex";

// Daily history of Iranian gold, coin and free-market currency (end of day).
// Unofficial public endpoint: no data contract. See docs/decisions.md #11.
const num = (s: string) => Number(String(s).replace(/<[^>]+>/g, "").replace(/,/g, ""));

/** Rial rows are converted to toman; pass rial=false for dollar series (ounce, silver). */
export function parseTgju(rows: string[][], rial = true): Candle[] {
  const k = rial ? 10 : 1;
  // columns: open, low, high, close, change, change%, gregorian yyyy/mm/dd, jalali
  return rows
    .map((r) => {
      const [y, m, d] = r[6].split("/").map(Number);
      // the Tehran trading day, stamped at 00:00 UTC like other daily bars
      return { t: Date.UTC(y, m - 1, d) / 1000, o: num(r[0]) / k, l: num(r[1]) / k, h: num(r[2]) / k, c: num(r[3]) / k, v: 0 };
    })
    .filter((c) => c.c > 0)
    .sort((a, b) => a.t - b.t);
}

export const tgju: Provider = {
  id: "tgju",
  async candles(ticker, tf, limit) {
    if (tf !== "1D" && tf !== "1W" && tf !== "1M") throw new Error("tgju: daily only");
    const n = Math.max(60, Math.min(tf === "1W" ? limit * 7 : tf === "1M" ? limit * 26 : limit, 3000));
    // ticker "silver:usd" = dollar-priced series
    const [key, unit] = ticker.split(":");
    const r = await fetch(`https://api.tgju.org/v1/market/indicator/summary-table-data/${encodeURIComponent(key)}?length=${n}&start=0`, {
      signal: AbortSignal.timeout(10000), cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (Namagar)" },
    });
    if (!r.ok) throw new Error(`tgju ${r.status}`);
    const j = (await r.json()) as { data: string[][] };
    let c = parseTgju(j.data || [], unit !== "usd");
    if (tf === "1W") c = aggregate(c, 604800);
    if (tf === "1M") c = aggregate(c, 2592000);
    return c.slice(-limit);
  },
};
