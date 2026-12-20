// Live price hub. One upstream connection per (symbol, timeframe) is shared by
// every viewer; it closes when the last viewer leaves. Binance-sourced symbols
// stream over WebSocket; anything else is polled.
import type { Candle, Timeframe } from "../market/types";
import { findInstrument } from "../market/instruments";
import { getSeries } from "../market/registry";

export type LiveEvent = { type: "bar"; candle: Candle; source: string; live: boolean } | { type: "status"; live: boolean; source: string };
type Listener = (e: LiveEvent) => void;
const KLINE: Record<Timeframe, string> = { "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "2h": "2h", "4h": "4h", "6h": "6h", "12h": "12h", "1D": "1d", "1W": "1w", "1M": "1M" };

class Feed {
  listeners = new Set<Listener>();
  private ws: WebSocket | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private retry = 0;
  private closed = false;
  live = false;
  constructor(readonly symbol: string, readonly tf: Timeframe, private onEmpty: () => void) {}

  start() {
    const inst = findInstrument(this.symbol)!;
    const primary = inst.sources[0];
    if (primary.provider === "binance") this.connect(primary.ticker); else this.poll();
  }
  private emit(e: LiveEvent) { for (const l of this.listeners) l(e); }

  private connect(ticker: string) {
    if (this.closed) return;
    const base = process.env.BINANCE_WS || "wss://data-stream.binance.vision";
    const ws = new WebSocket(`${base}/ws/${ticker.toLowerCase()}@kline_${KLINE[this.tf]}`);
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; this.live = true; this.stopPoll(); this.emit({ type: "status", live: true, source: "binance" }); };
    ws.onmessage = (m) => {
      try {
        const k = JSON.parse(String(m.data)).k;
        this.emit({ type: "bar", source: "binance", live: true, candle: { t: k.t / 1000, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v } });
      } catch {}
    };
    ws.onclose = () => {
      if (this.closed) return;
      this.live = false; this.emit({ type: "status", live: false, source: "binance" });
      this.poll(); // keep prices moving while the socket is down
      const wait = Math.min(30_000, 1000 * 2 ** this.retry++);
      setTimeout(() => this.connect(ticker), wait);
    };
    ws.onerror = () => ws.close();
  }

  private poll() {
    if (this.timer) return;
    const tick = async () => {
      try {
        const s = await getSeries(this.symbol, this.tf, 3);
        for (const c of s.candles) this.emit({ type: "bar", candle: c, source: s.source, live: false });
      } catch {}
    };
    const eod = !!findInstrument(this.symbol)?.timeframes;
    tick(); this.timer = setInterval(tick, eod ? 5 * 60_000 : 10_000);
  }
  private stopPoll() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  remove(l: Listener) {
    this.listeners.delete(l);
    if (!this.listeners.size) setTimeout(() => { if (!this.listeners.size) this.stop(); }, 30_000);
  }
  stop() { this.closed = true; this.stopPoll(); this.ws?.close(); this.onEmpty(); }
}

const g = globalThis as unknown as { __feeds?: Map<string, Feed> };
const feeds = (g.__feeds ??= new Map());

export function subscribe(symbol: string, tf: Timeframe, l: Listener) {
  const key = `${symbol}:${tf}`;
  let f = feeds.get(key);
  if (!f) { f = new Feed(symbol, tf, () => feeds.delete(key)); feeds.set(key, f); f.start(); }
  f.listeners.add(l);
  if (f.live) l({ type: "status", live: true, source: "binance" });
  const feed = f;
  return () => feed.remove(l);
}
export const feedCount = () => feeds.size;
