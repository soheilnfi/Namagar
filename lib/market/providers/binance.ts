import type { Candle, Provider, Timeframe } from "../types";

const TF: Record<Timeframe, string> = { "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "2h": "2h", "4h": "4h", "6h": "6h", "12h": "12h", "1D": "1d", "1W": "1w", "1M": "1M" };

export const binance: Provider = {
  id: "binance",
  async candles(ticker, tf, limit) {
    const base = process.env.BINANCE_API || "https://data-api.binance.vision";
    const r = await fetch(`${base}/api/v3/klines?symbol=${encodeURIComponent(ticker)}&interval=${TF[tf]}&limit=${Math.min(limit, 1000)}`, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!r.ok) throw new Error(`binance ${r.status}`);
    const rows = (await r.json()) as [number, string, string, string, string, string][];
    return rows.map(([t, o, h, l, c, v]) => ({ t: t / 1000, o: +o, h: +h, l: +l, c: +c, v: +v }));
  },
};
