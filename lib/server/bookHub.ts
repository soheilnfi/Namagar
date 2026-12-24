// Order-book snapshots kept in memory for symbols someone is watching: the depth curve needs the current book,
// the heat map needs the book over time, and the exchange serves no history of it. A symbol is polled only while
// requests for it keep arriving, and at most a few symbols at once.
import { heatColumn, niceStep, parseBook, type Book } from "../market/orderflow";
import { analysisLimits } from "./settings";

const SPOT = () => process.env.BINANCE_API || "https://data-api.binance.vision";
// Five thousand levels cost 250 request weight of the exchange's 6000 a minute per address: three symbols every
// 20 seconds, and at most six newly opened symbols a minute, stay far below it whatever visitors do. The numbers
// come from the admin panel (analysis settings) and are held inside safe ranges by analysisLimits.
const cfg = () => { const a = analysisLimits(); return { EVERY: a.bookEverySec * 1000, KEEP: a.bookKeep, IDLE: a.bookIdleSec * 1000, MAX_WATCHED: a.bookMaxWatched, MAX_STARTS: a.bookMaxStarts }; };
const starts: number[] = [];
type Col = { t: number; mid: number; k0: number; q: number[] };
type Watch = { ticker: string; every: number; step: number; book: Book | null; at: number; cols: Col[]; seen: number; timer: ReturnType<typeof setInterval>; error?: string };
const g = globalThis as unknown as { __bookHub?: Map<string, Watch> };
const hub: Map<string, Watch> = (g.__bookHub ??= new Map<string, Watch>());

async function pull(w: Watch) {
  const { IDLE, KEEP } = cfg();
  if (Date.now() - w.seen > IDLE) { clearInterval(w.timer); hub.delete(w.ticker); return; }
  try {
    const r = await fetch(`${SPOT()}/api/v3/depth?symbol=${encodeURIComponent(w.ticker)}&limit=5000`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!r.ok) throw new Error(`binance ${r.status}`);
    const book = parseBook(await r.json()); const bb = book.bids[0]?.[0], ba = book.asks[0]?.[0]; if (!bb || !ba) throw new Error("empty book");
    const mid = (bb + ba) / 2; if (!w.step) w.step = niceStep(mid * 0.0002);
    w.book = book; w.at = Date.now(); w.error = undefined;
    const t = Math.floor(w.at / 1000); if (!w.cols.length || t - w.cols[w.cols.length - 1].t >= w.every / 1000 - 1) { w.cols.push({ t, mid, ...heatColumn(book, w.step, mid) }); while (w.cols.length > KEEP) w.cols.shift(); }
  } catch (e) { w.error = (e as Error).message; }
}
/** Starts (or keeps) watching a ticker and returns its state; the first call waits for the first snapshot. */
export async function watchBook(ticker: string) {
  let w = hub.get(ticker);
  if (!w) {
    const { EVERY, MAX_WATCHED, MAX_STARTS } = cfg(); const now = Date.now(); while (starts.length && now - starts[0] > 60_000) starts.shift();
    if (starts.length >= MAX_STARTS) throw new Error("busy"); starts.push(now);
    while (hub.size >= MAX_WATCHED) { const oldest = [...hub.values()].sort((a, b) => a.seen - b.seen)[0]; clearInterval(oldest.timer); hub.delete(oldest.ticker); }
    w = { ticker, every: EVERY, step: 0, book: null, at: 0, cols: [], seen: Date.now(), timer: setInterval(() => { const x = hub.get(ticker); if (x) void pull(x); }, EVERY) };
    w.timer.unref?.(); hub.set(ticker, w); await pull(w);
  }
  w.seen = Date.now(); return w;
}
