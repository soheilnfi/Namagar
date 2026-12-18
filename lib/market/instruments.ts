import type { Instrument, Timeframe } from "./types";

const EOD: Timeframe[] = ["1D", "1W"];
const tgju = (symbol: string, nameFa: string, market: Instrument["market"], ticker: string): Instrument =>
  ({ symbol, nameFa, market, quote: ticker.endsWith(":usd") ? "USD" : "IRT", decimals: ticker.endsWith(":usd") ? 2 : 0, tradingHours: "24x7", timeframes: EOD, sources: [{ provider: "tgju", ticker }] });
const tse = (symbol: string, nameFa: string, insCode: string): Instrument =>
  ({ symbol, nameFa, market: "stock", quote: "IRT", decimals: 0, tradingHours: "tse", timeframes: EOD, sources: [{ provider: "tsetmc", ticker: insCode }] });

// Free-data markets first (spec §21, phase 0). Each lists sources in priority order.
export const INSTRUMENTS: Instrument[] = [
  { symbol: "BTCUSDT", nameFa: "بیت‌کوین / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "BTCUSDT" }] },
  { symbol: "ETHUSDT", nameFa: "اتریوم / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "ETHUSDT" }] },
  { symbol: "SOLUSDT", nameFa: "سولانا / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "SOLUSDT" }] },
  { symbol: "BNBUSDT", nameFa: "بی‌ان‌بی / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "BNBUSDT" }] },
  { symbol: "XRPUSDT", nameFa: "ریپل / تتر", market: "crypto", quote: "USDT", decimals: 4, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "XRPUSDT" }] },
  { symbol: "TONUSDT", nameFa: "تون‌کوین / تتر", market: "crypto", quote: "USDT", decimals: 3, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "TONUSDT" }] },
  { symbol: "XAUUSD", nameFa: "انس طلا (دلار)", market: "gold", quote: "USD", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "PAXGUSDT" }] },
  { symbol: "BTCIRT", nameFa: "بیت‌کوین / تومان", market: "crypto", quote: "IRT", decimals: 0, tradingHours: "24x7", sources: [{ provider: "nobitex", ticker: "BTCIRT" }, { provider: "wallex", ticker: "BTCTMN" }] },
  { symbol: "USDTIRT", nameFa: "تتر / تومان (دلار آزاد)", market: "fx", quote: "IRT", decimals: 0, tradingHours: "24x7", sources: [{ provider: "nobitex", ticker: "USDTIRT" }, { provider: "wallex", ticker: "USDTTMN" }] },
  { symbol: "XAUIRT", nameFa: "طلا (پکس‌گلد) / تومان", market: "gold", quote: "IRT", decimals: 0, tradingHours: "24x7", sources: [{ provider: "nobitex", ticker: "PAXGIRT" }, { provider: "wallex", ticker: "PAXGTMN" }] },
  // Iranian gold, coin and free-market currency: end of day
  tgju("SEKKEH", "سکه امامی", "gold", "sekee"),
  tgju("SEKKEB", "سکه بهار آزادی", "gold", "sekeb"),
  tgju("NIM", "نیم سکه", "gold", "nim"),
  tgju("ROB", "ربع سکه", "gold", "rob"),
  tgju("GERAMI", "سکه گرمی", "gold", "gerami"),
  tgju("GERAM18", "طلای ۱۸ عیار (گرم)", "gold", "geram18"),
  tgju("GERAM24", "طلای ۲۴ عیار (گرم)", "gold", "geram24"),
  tgju("SILVER999", "نقره ۹۹۹ (گرم)", "metal", "silver_999"),
  tgju("XAGUSD", "انس نقره (دلار)", "metal", "silver:usd"),
  tgju("MESGHAL", "مثقال طلا", "gold", "mesghal"),
  tgju("USDIRT", "دلار آزاد", "fx", "price_dollar_rl"),
  tgju("EURIRT", "یورو آزاد", "fx", "price_eur"),
  // Tehran Stock Exchange: end of day
  tse("FOOLAD", "فولاد — فولاد مبارکه اصفهان", "46348559193224090"),
  tse("FAMELI", "فملی — ملی صنایع مس ایران", "35425587644337450"),
  tse("SHAPNA", "شپنا — پالایش نفت اصفهان", "7745894403636165"),
  tse("KHODRO", "خودرو — ایران خودرو", "65883838195688438"),
  tse("VABEMELLAT", "وبملت — بانک ملت", "778253364357513"),
];
export const findInstrument = (s: string) => INSTRUMENTS.find((i) => i.symbol === s.toUpperCase());
export const MARKET_FA: Record<Instrument["market"], string> = { crypto: "رمزارز", gold: "طلا", fx: "ارز", metal: "فلزات", stock: "بورس" };
