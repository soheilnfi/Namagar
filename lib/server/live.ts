// Live price hub. One upstream connection per (symbol, timeframe) is shared by
// every viewer; it closes when the last viewer leaves. Binance-sourced symbols
// stream over WebSocket; anything else is polled.
import type { Candle, Timeframe } from "../market/types";
import { findInstrument } from "../market/instruments";
import { getSeries } from "../market/registry";

export type LiveEvent = { type: "bar"; candle: Candle; source: string; live: boolean; backup?: boolean } | { type: "status"; live: boolean; source: string };
type Listener = (e: LiveEvent) => void;
const KLINE: Record<Timeframe, string> = { "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "2h": "2h", "4h": "4h", "6h": "6h", "12h": "12h", "1D": "1d", "1W": "1w", "1M": "1M" };

/** One bar kept current from both upstream messages: every trade moves the close (and high/low) at once; the bar message,
 *  sent only every two seconds, is right about everything else. Prices are strings as the exchange sends them. */
type RawBar = { t: number; T: number; L: number; o: string; h: string; l: string; c: string; v: string };
type RawTrade = { p: string; l: number; T: number };
export class LiveBar {
  private bar: Candle | null = null; private end = 0; private lastTrade = 0;
  onBar(k: RawBar): Candle {
    const next = { t: k.t / 1000, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v };
    // a trade newer than this bar message has already been shown: don't step back to the older price
    if (this.bar?.t === next.t && this.lastTrade > k.L) { next.c = this.bar.c; next.h = Math.max(next.h, this.bar.c); next.l = Math.min(next.l, this.bar.c); } else this.lastTrade = k.L;
    this.end = k.T; return (this.bar = next);
  }
  /** null when nothing visible changed, or the trade belongs to a bar we have not seen open yet */
  onTrade(x: RawTrade): Candle | null {
    const b = this.bar; const p = +x.p; if (!b || x.l <= this.lastTrade || x.T > this.end || x.T < b.t * 1000 || !(p > 0)) return null;
    this.lastTrade = x.l; if (p === b.c) return null;
    return (this.bar = { ...b, c: p, h: Math.max(b.h, p), l: Math.min(b.l, p) });
  }
}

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
    const ws = new WebSocket(`${base}/stream?streams=${ticker.toLowerCase()}@kline_${KLINE[this.tf]}/${ticker.toLowerCase()}@aggTrade`);
    this.ws = ws; const bar = new LiveBar();
    // blocked or cut connections often neither open nor close: without a bar for a while, poll (which falls back to
    // the domestic exchanges) and connect again
    let ended = false; let quiet: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => { clearTimeout(quiet); quiet = setTimeout(end, ms); };
    const end = () => {
      if (ended) return; ended = true; clearTimeout(quiet); try { ws.close(); } catch {}
      if (this.closed) return;
      this.live = false; this.emit({ type: "status", live: false, source: "binance" });
      this.poll(); // keep prices moving while the socket is down
      setTimeout(() => this.connect(ticker), Math.min(30_000, 1000 * 2 ** this.retry++));
    };
    wait(6_000);
    ws.onopen = () => { if (!ended) wait(60_000); };
    ws.onmessage = (m) => {
      if (ended) return; wait(60_000);
      if (!this.live) { this.retry = 0; this.live = true; this.stopPoll(); this.emit({ type: "status", live: true, source: "binance" }); }
      try {
        const d = JSON.parse(String(m.data)).data; const candle = d.k ? bar.onBar(d.k) : bar.onTrade(d);
        if (candle) this.emit({ type: "bar", source: "binance", live: true, candle });
      } catch {}
    };
    ws.onclose = end; ws.onerror = end;
  }

  private poll() {
    if (this.timer) return;
    const tick = async () => {
      try {
        const s = await getSeries(this.symbol, this.tf, 3);
        for (const c of s.candles) this.emit({ type: "bar", candle: c, source: s.source, live: false, backup: s.backup });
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
