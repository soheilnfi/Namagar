import type { Provider, Timeframe } from "../types";
import { TF_SECONDS } from "../types";
import { aggregate } from "./nobitex";

// Wallex UDF history; prices already in the market's own unit (toman for TMN, tether for USDT).
const RES: Record<Timeframe, [string, Timeframe]> = { "1m": ["1", "1m"], "3m": ["1", "1m"], "5m": ["5", "5m"], "15m": ["15", "15m"], "30m": ["15", "15m"], "1h": ["60", "1h"], "2h": ["60", "1h"], "4h": ["60", "1h"], "6h": ["60", "1h"], "12h": ["60", "1h"], "1D": ["1D", "1D"], "1W": ["1D", "1D"], "1M": ["1D", "1D"] };

export const wallex: Provider = {
  id: "wallex",
  async candles(ticker, tf, limit) {
    const base = process.env.WALLEX_API || "https://api.wallex.ir";
    const [res, srcTf] = RES[tf];
    const ratio = TF_SECONDS[tf] / TF_SECONDS[srcTf];
    const to = Math.floor(Date.now() / 1000);
    const from = to - TF_SECONDS[srcTf] * Math.min(limit * ratio, 2000);
    const r = await fetch(`${base}/v1/udf/history?symbol=${encodeURIComponent(ticker)}&resolution=${res}&from=${from}&to=${to}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error(`wallex ${r.status}`);
    const j = (await r.json()) as { s: string; t: number[]; o: string[]; h: string[]; l: string[]; c: string[]; v: string[] };
    if (j.s !== "ok") throw new Error(`wallex status ${j.s}`);
    let rows = j.t.map((t, i) => ({ t, o: +j.o[i], h: +j.h[i], l: +j.l[i], c: +j.c[i], v: +j.v[i] }));
    if (ratio > 1) rows = aggregate(rows, TF_SECONDS[tf]);
    return rows.slice(-limit);
  },
};
