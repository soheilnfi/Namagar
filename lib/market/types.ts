export type Market = "crypto" | "gold" | "fx" | "metal" | "commodity" | "stock";
export type Timeframe = "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "6h" | "12h" | "1D" | "1W" | "1M";
export const TIMEFRAMES: Timeframe[] = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1D", "1W", "1M"];
/** 1M is a calendar month; 30 days here is only its nominal length (spacing, countdowns). */
export const TF_SECONDS: Record<Timeframe, number> = { "1m": 60, "3m": 180, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "2h": 7200, "4h": 14400, "6h": 21600, "12h": 43200, "1D": 86400, "1W": 604800, "1M": 2592000 };
export const TF_FA: Record<Timeframe, string> = { "1m": "۱ دقیقه", "3m": "۳ دقیقه", "5m": "۵ دقیقه", "15m": "۱۵ دقیقه", "30m": "۳۰ دقیقه", "1h": "۱ ساعت", "2h": "۲ ساعت", "4h": "۴ ساعت", "6h": "۶ ساعت", "12h": "۱۲ ساعت", "1D": "روزانه", "1W": "هفتگی", "1M": "ماهانه" };
/** End-of-day symbols list the timeframes their source has; a month is always built from days. */
export const tfAvailable = (inst: { timeframes?: Timeframe[] }, tf: Timeframe) => !inst.timeframes || inst.timeframes.includes(tf) || (tf === "1M" && inst.timeframes.includes("1D"));

/** One OHLCV bar. t = bar open time, unix seconds UTC. */
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
/** Every figure carries its source, time and freshness (spec §1). */
export type Freshness = "live" | "delayed" | "eod";
export type SeriesResult = { symbol: string; tf: Timeframe; candles: Candle[]; source: string; freshness: Freshness; asOf: number;
  /** Priced by a domestic exchange because the global source did not answer. */
  backup?: boolean };
export type Quote = { symbol: string; last: number; changePct: number; source: string; freshness: Freshness; asOf: number; backup?: boolean; /** exchange symbols carry their name */ nameFa?: string };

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
