import type { Candle, Provider, Timeframe } from "../types";
import { TF_SECONDS } from "../types";

// UDF resolutions; 4h and 1W are built from 1h / 1D.
const RES: Record<Timeframe, [string, Timeframe]> = { "1m": ["1", "1m"], "3m": ["1", "1m"], "5m": ["5", "5m"], "15m": ["15", "15m"], "30m": ["15", "15m"], "1h": ["60", "1h"], "2h": ["60", "1h"], "4h": ["60", "1h"], "6h": ["60", "1h"], "12h": ["60", "1h"], "1D": ["D", "1D"], "1W": ["D", "1D"], "1M": ["D", "1D"] };

export function aggregate(c: Candle[], step: number): Candle[] {
  const out: Candle[] = [];
  for (const k of c) {
    // weeks start Monday 00:00 UTC (epoch was Thursday → +3 days offset); months are calendar months
    const off = step === 604800 ? 3 * 86400 : 0;
    const t = step === 2592000 ? (() => { const d = new Date(k.t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; })() : Math.floor((k.t + off) / step) * step - off;
    const last = out[out.length - 1];
    if (last && last.t === t) { last.h = Math.max(last.h, k.h); last.l = Math.min(last.l, k.l); last.c = k.c; last.v += k.v; }
    else out.push({ ...k, t });
  }
  return out;
}

type Udf = { t: number[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] };
/** Rial markets are shown in toman, USDT markets as they are. Daily bars open at Tehran midnight (20:30 UTC the day
 *  before); they get that day's 00:00 UTC, as on every other source, so days don't double up when sources switch. */
export function parseNobitex(j: Udf, ticker: string, daily: boolean): Candle[] {
  const k = /USDT$/i.test(ticker) ? 1 : 10;
  return j.t.map((t, i) => ({ t: daily ? Math.round(t / 86400) * 86400 : t, o: j.o[i] / k, h: j.h[i] / k, l: j.l[i] / k, c: j.c[i] / k, v: j.v[i] }));
}

export const nobitex: Provider = {
  id: "nobitex",
  async candles(ticker, tf, limit) {
    const base = process.env.NOBITEX_API || "https://apiv2.nobitex.ir";
    const [res, srcTf] = RES[tf];
    const ratio = TF_SECONDS[tf] / TF_SECONDS[srcTf];
    const to = Math.floor(Date.now() / 1000);
    const from = to - TF_SECONDS[srcTf] * Math.min(limit * ratio, 2000);
    // at most 500 bars a page, newest page first; a missing older page only shortens the history
    const page = async (n: number): Promise<Candle[]> => {
      const r = await fetch(`${base}/market/udf/history?symbol=${encodeURIComponent(ticker)}&resolution=${res}&from=${from}&to=${to}&page=${n}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (!r.ok) throw new Error(`nobitex ${r.status}`);
      const j = (await r.json()) as Udf & { s: string };
      if (j.s !== "ok") throw new Error(`nobitex status ${j.s}`);
      return parseNobitex(j, ticker, srcTf === "1D");
    };
    const pages = Math.ceil(Math.min(limit * ratio, 2000) / 500);
    const got = await Promise.all(Array.from({ length: pages }, (_, n) => (n ? page(n + 1).catch(() => []) : page(1))));
    let rows = [...new Map(got.flat().map((c) => [c.t, c])).values()].sort((a, b) => a.t - b.t);
    if (ratio > 1) rows = aggregate(rows, TF_SECONDS[tf]);
    return rows.slice(-limit);
  },
};
