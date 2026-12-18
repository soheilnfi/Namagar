export type Market = "crypto" | "gold" | "fx" | "metal" | "stock";
export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1D" | "1W";
export const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "4h", "1D", "1W"];
export const TF_SECONDS: Record<Timeframe, number> = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1D": 86400, "1W": 604800 };

/** One OHLCV bar. t = bar open time, unix seconds UTC. */
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
/** Every figure carries its source, time and freshness (spec §1). */
export type Freshness = "live" | "delayed" | "eod";
export type SeriesResult = { symbol: string; tf: Timeframe; candles: Candle[]; source: string; freshness: Freshness; asOf: number };
export type Quote = { symbol: string; last: number; changePct: number; source: string; freshness: Freshness; asOf: number };

export type SourceRef = { provider: string; ticker: string };
export type Instrument = {
  symbol: string; nameFa: string; market: Market; quote: "USDT" | "IRT" | "USD";
  decimals: number; sources: SourceRef[]; tradingHours: "24x7" | "tse";
  /** Only these timeframes exist (end-of-day sources). Default: all. */
  timeframes?: Timeframe[];
};

/** A swappable data source (spec §2: every source must be replaceable). */
export interface Provider {
  id: string;
  candles(ticker: string, tf: Timeframe, limit: number): Promise<Candle[]>;
}
