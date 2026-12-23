import type { Provider, SeriesResult, Timeframe, Quote } from "./types";
import { TF_SECONDS, tfAvailable } from "./types";
import { findInstrument } from "./instruments";
import { claimRetry, isBackup, markDown, markUp, orderSources, unreachable } from "./failover";
import { DataError, whyOf, type Why } from "./errors";
import { binance } from "./providers/binance";
import { nobitex } from "./providers/nobitex";
import { wallex } from "./providers/wallex";
import { tgju } from "./providers/tgju";
import { tsetmc } from "./providers/tsetmc";
import { saveCandles, loadCandles } from "../server/candleStore";
import { recordProvider } from "../server/health";
import { syncInstruments } from "./instrumentsServer";

const PROVIDERS: Record<string, Provider> = { binance, nobitex, wallex, tgju, tsetmc };
const cache = new Map<string, { at: number; v: SeriesResult }>();
/** Per-provider health, for monitoring feed freshness. */
export const health: Record<string, { lastOk?: number; lastError?: { at: number; message: string } }> = {};
const TTL = (tf: Timeframe) => Math.min(30_000, TF_SECONDS[tf] * 250);
const EOD_TTL = 10 * 60_000;

/** Tries each source in order; a dead source falls through to the next (spec §2). */
export async function getSeries(symbol: string, tf: Timeframe, limit = 500): Promise<SeriesResult> {
  await syncInstruments();
  const inst = findInstrument(symbol);
  if (!inst) throw new DataError("unknown");
  if (!tfAvailable(inst, tf)) throw new DataError("timeframe");
  const key = `${inst.symbol}:${tf}:${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (inst.timeframes ? EOD_TTL : TTL(tf))) return hit.v;
  const errors: string[] = []; let why: Why = "other";
  for (const src of orderSources(inst.sources)) {
    const p = PROVIDERS[src.provider];
    if (!p) continue;
    const t0 = Date.now(); claimRetry(p.id);
    try {
      const candles = await p.candles(src.ticker, tf, limit);
      if (!candles.length) throw new Error("empty");
      (health[p.id] ??= {}).lastOk = Date.now(); markUp(p.id); recordProvider(p.id, true, Date.now() - t0);
      const backup = isBackup(inst.sources, p.id) || undefined;
      const v: SeriesResult = { symbol: inst.symbol, tf, candles, source: p.id, freshness: inst.timeframes ? "eod" : "delayed", asOf: Math.floor(Date.now() / 1000), backup };
      cache.set(key, { at: Date.now(), v });
      // the archive of a global symbol stays global: domestic prices are never written over it
      if (!backup) saveCandles(inst.symbol, tf, candles, p.id).catch((e) => console.error("candle archive", e.message));
      return v;
    } catch (e) {
      if (unreachable(e)) markDown(src.provider);
      if (!errors.length) why = whyOf(e); // the main source's reason is the one worth telling
      errors.push(`${src.provider}: ${(e as Error).message}`);
      (health[src.provider] ??= {}).lastError = { at: Date.now(), message: (e as Error).message }; recordProvider(src.provider, false, Date.now() - t0, (e as Error).message);
    }
  }
  if (hit) return hit.v; // stale beats nothing; asOf tells the user how old
  const archived = await loadCandles(inst.symbol, tf, limit).catch(() => null);
  if (archived) {
    const last = archived.candles[archived.candles.length - 1];
    return { symbol: inst.symbol, tf, candles: archived.candles, source: `${archived.source} (آرشیو)`, freshness: "eod", asOf: last.t + TF_SECONDS[tf] };
  }
  const cause = errors.join("; "); console.error("no data:", inst.symbol, tf, cause);
  throw new DataError(why, inst.sources[0]?.provider === "tsetmc", cause);
}

export async function getQuote(symbol: string): Promise<Quote> {
  const s = await getSeries(symbol, "1D", 2);
  const [prev, last] = s.candles.length > 1 ? s.candles.slice(-2) : [s.candles[0], s.candles[0]];
  return { symbol: s.symbol, last: last.c, changePct: prev.c ? ((last.c - prev.c) / prev.c) * 100 : 0, source: s.source, freshness: s.freshness, asOf: s.asOf, backup: s.backup };
}

/** Latest price from one specific source (for cross-exchange tables). Cached 20 s. */
const lastCache = new Map<string, { at: number; v: number }>();
export async function providerLast(provider: string, ticker: string): Promise<number> {
  const key = `${provider}:${ticker}`; const hit = lastCache.get(key);
  if (hit && Date.now() - hit.at < 20_000) return hit.v;
  const p = PROVIDERS[provider]; if (!p) throw new Error("unknown provider");
  const c = await p.candles(ticker, provider === "tgju" ? "1D" : "1m", provider === "tgju" ? 2 : 3);
  const v = c[c.length - 1]?.c; if (!v) throw new Error("no price");
  lastCache.set(key, { at: Date.now(), v }); return v;
}
