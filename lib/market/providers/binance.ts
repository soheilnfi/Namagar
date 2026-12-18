import type { Candle, Provider, Timeframe } from "../types";

const TF: Record<Timeframe, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1D": "1d", "1W": "1w" };

export const binance: Provider = {
  id: "binance",
  async candles(ticker, tf, limit) {
    const base = process.env.BINANCE_API || "https://data-api.binance.vision";
    const r = await fetch(`${base}/api/v3/klines?symbol=${encodeURIComponent(ticker)}&interval=${TF[tf]}&limit=${Math.min(limit, 1000)}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error(`binance ${r.status}`);
    const rows = (await r.json()) as [number, string, string, string, string, string][];
    return rows.map(([t, o, h, l, c, v]) => ({ t: t / 1000, o: +o, h: +h, l: +l, c: +c, v: +v }));
  },
};
