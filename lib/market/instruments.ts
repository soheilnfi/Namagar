import type { Instrument, Timeframe } from "./types";

const EOD: Timeframe[] = ["1D", "1W"];
const tgju = (symbol: string, nameFa: string, market: Instrument["market"], ticker: string): Instrument =>
  ({ symbol, nameFa, market, quote: ticker.endsWith(":usd") ? "USD" : "IRT", decimals: ticker.endsWith(":usd") ? 2 : 0, tradingHours: "24x7", timeframes: EOD, sources: [{ provider: "tgju", ticker }] });
const tse = (symbol: string, nameFa: string, insCode: string): Instrument =>
  ({ symbol, nameFa, market: "stock", quote: "IRT", decimals: 0, tradingHours: "tse", timeframes: EOD, sources: [{ provider: "tsetmc", ticker: insCode }] });

/** Global price from Binance; when it is unreachable, the same pair on the Iranian exchanges. */
const usdt = (pair: string) => [{ provider: "binance", ticker: pair }, { provider: "nobitex", ticker: pair }, { provider: "wallex", ticker: pair }];

// Free-data markets first (spec §21, phase 0). Each lists sources in priority order.
export const BUILTIN: Instrument[] = [
  { symbol: "BTCUSDT", nameFa: "بیت‌کوین / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: usdt("BTCUSDT") },
  { symbol: "ETHUSDT", nameFa: "اتریوم / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: usdt("ETHUSDT") },
  { symbol: "SOLUSDT", nameFa: "سولانا / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: usdt("SOLUSDT") },
  { symbol: "BNBUSDT", nameFa: "بی‌ان‌بی / تتر", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: usdt("BNBUSDT") },
  { symbol: "XRPUSDT", nameFa: "ریپل / تتر", market: "crypto", quote: "USDT", decimals: 4, tradingHours: "24x7", sources: usdt("XRPUSDT") },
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
  // Global commodities, end of day, in dollars. Only the series the source really serves are listed: when checked on
  // 2026-12-24 its copper, zinc, lead, nickel, tin and WTI pages (basemetal-copper, basemetal-zinc, basemetal-lead,
  // basemetal-nickel, basemetal-tin, energy-crude-oil) answered with a server error, so they are not here.
  tgju("BRENT", "نفت برنت (دلار، هر بشکه)", "commodity", "energy-brent-oil:usd"),
  tgju("NATGAS", "گاز طبیعی آمریکا (دلار)", "commodity", "energy-natural-gas:usd"),
  tgju("NAPHTHA", "نفتا (دلار، هر تن)", "commodity", "naphtha:usd"),
  tgju("COKINGCOAL", "زغال‌سنگ کک‌شو (دلار، هر تن)", "commodity", "coking_coal:usd"),
  tgju("ALUMINIUM", "آلومینیوم (دلار، هر تن)", "metal", "basemetal-aluminum:usd"),
  // Tehran Stock Exchange: end of day
  tse("FOOLAD", "فولاد — فولاد مبارکه اصفهان", "46348559193224090"),
  tse("FAMELI", "فملی — ملی صنایع مس ایران", "35425587644337450"),
  tse("SHAPNA", "شپنا — پالایش نفت اصفهان", "7745894403636165"),
  tse("KHODRO", "خودرو — ایران خودرو", "65883838195688438"),
  tse("VABEMELLAT", "وبملت — بانک ملت", "778253364357513"),
];
/**
 * Live list: the built-in symbols merged with the admin panel's overrides (instruments_admin), applied on the
 * server by lib/market/instrumentsServer. Mutated in place so every importer sees the same list.
 */
export const INSTRUMENTS: Instrument[] = [...BUILTIN];
export type InstrumentOverride = { symbol: string; data: Partial<Instrument>; enabled: boolean; position: number };
export function applyInstrumentOverrides(rows: InstrumentOverride[]) {
  const by = new Map(rows.map((r) => [r.symbol, r]));
  const out: (Instrument & { pos: number })[] = [];
  BUILTIN.forEach((b, i) => { const o = by.get(b.symbol); if (o && !o.enabled) return; out.push({ ...b, ...(o?.data ?? {}), symbol: b.symbol, pos: o?.position ?? i }); });
  for (const r of rows) if (!BUILTIN.some((b) => b.symbol === r.symbol) && r.enabled && r.data.sources?.length && r.data.nameFa && r.data.market && r.data.quote)
    out.push({ ...({ decimals: 0, tradingHours: "24x7" } as Partial<Instrument>), ...(r.data as Instrument), symbol: r.symbol, pos: r.position || 1000 });
  out.sort((a, b) => a.pos - b.pos);
  INSTRUMENTS.splice(0, INSTRUMENTS.length, ...out.map(({ pos: _p, ...i }) => i));
}
/** Names of TSE instruments seen in the latest market snapshot (filled by lib/tse/server). */
export const tseNames = new Map<string, string>();
const TSE_SYM = /^TSE_(\d{5,20})$/;
export const tseSymbol = (insCode: string) => INSTRUMENTS.find((i) => i.sources.some((x) => x.provider === "tsetmc" && x.ticker === insCode))?.symbol ?? `TSE_${insCode}`;
export const tseCode = (symbol: string) => findInstrument(symbol)?.sources.find((x) => x.provider === "tsetmc")?.ticker ?? null;
/** Any TSE instrument is addressable as TSE_<insCode>, besides the curated list. */
export function findInstrument(s: string): Instrument | undefined {
  const u = s.toUpperCase(); const hit = INSTRUMENTS.find((i) => i.symbol === u); if (hit) return hit;
  const m = TSE_SYM.exec(u); if (!m) return undefined;
  const curated = INSTRUMENTS.find((i) => i.sources.some((x) => x.provider === "tsetmc" && x.ticker === m[1])); if (curated) return curated;
  return tse(u, tseNames.get(m[1]) ?? u, m[1]);
}
export const MARKET_FA: Record<Instrument["market"], string> = { crypto: "رمزارز", gold: "طلا", fx: "ارز", metal: "فلزات", commodity: "کالا و انرژی", stock: "بورس" };
/** Which trading-rule set applies (backtest and paper trading): Tehran exchange, toman-priced, or crypto/dollar. */
export function ruleMarket(symbol: string): "tse" | "irt" | "crypto" | null {
  const i = findInstrument(symbol); return !i ? null : i.market === "stock" ? "tse" : i.quote === "IRT" ? "irt" : "crypto";
}
