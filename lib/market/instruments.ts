import type { Instrument } from "./types";

// Free-data markets first (spec §21, phase 0). Each lists sources in priority order.
export const INSTRUMENTS: Instrument[] = [
  { symbol: "BTCUSDT", nameFa: "بیت‌کوین / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "BTCUSDT" }] },
  { symbol: "ETHUSDT", nameFa: "اتریوم / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "ETHUSDT" }] },
  { symbol: "SOLUSDT", nameFa: "سولانا / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "SOLUSDT" }] },
  { symbol: "BNBUSDT", nameFa: "بی‌ان‌بی / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "BNBUSDT" }] },
  { symbol: "XRPUSDT", nameFa: "ریپل / تتر", market: "crypto", quote: "USDT", decimals: 4, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "XRPUSDT" }] },
  { symbol: "TONUSDT", nameFa: "تون‌کوین / تتر", market: "crypto", quote: "USDT", decimals: 3, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "TONUSDT" }] },
  { symbol: "XAUUSD", nameFa: "انس طلا (دلار)", market: "gold", quote: "USD", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "PAXGUSDT" }] },
  { symbol: "BTCIRT", nameFa: "بیت‌کوین / تومان", market: "crypto", quote: "IRT", decimals: 0, tradingHours: "24x7", sources: [{ provider: "nobitex", ticker: "BTCIRT" }] },
  { symbol: "USDTIRT", nameFa: "تتر / تومان (دلار آزاد)", market: "fx", quote: "IRT", decimals: 0, tradingHours: "24x7", sources: [{ provider: "nobitex", ticker: "USDTIRT" }] },
  { symbol: "XAUIRT", nameFa: "طلا (پکس‌گلد) / تومان", market: "gold", quote: "IRT", decimals: 0, tradingHours: "24x7", sources: [{ provider: "nobitex", ticker: "PAXGIRT" }] },
];
export const findInstrument = (s: string) => INSTRUMENTS.find((i) => i.symbol === s.toUpperCase());
export const MARKET_FA: Record<Instrument["market"], string> = { crypto: "رمزارز", gold: "طلا", fx: "ارز", metal: "فلزات", stock: "بورس" };
