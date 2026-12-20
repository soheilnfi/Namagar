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

export const nobitex: Provider = {
  id: "nobitex",
  async candles(ticker, tf, limit) {
    const base = process.env.NOBITEX_API || "https://api.nobitex.ir";
    const [res, srcTf] = RES[tf];
    const ratio = TF_SECONDS[tf] / TF_SECONDS[srcTf];
    const to = Math.floor(Date.now() / 1000);
    const from = to - TF_SECONDS[srcTf] * Math.min(limit * ratio, 2000);
    const r = await fetch(`${base}/market/udf/history?symbol=${encodeURIComponent(ticker)}&resolution=${res}&from=${from}&to=${to}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error(`nobitex ${r.status}`);
    const j = (await r.json()) as { s: string; t: number[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] };
    if (j.s !== "ok") throw new Error(`nobitex status ${j.s}`);
    // Nobitex prices are in rial; show toman.
    let rows: Candle[] = j.t.map((t, i) => ({ t, o: j.o[i] / 10, h: j.h[i] / 10, l: j.l[i] / 10, c: j.c[i] / 10, v: j.v[i] }));
    if (ratio > 1) rows = aggregate(rows, TF_SECONDS[tf]);
    return rows.slice(-limit);
  },
};
