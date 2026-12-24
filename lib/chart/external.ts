// Sub-pane studies whose series come from the server instead of the indicator library (client-safe list).
// iran_*: Tehran stocks (individual/institutional history). flow_*: any symbol priced on Binance.
// deriv_*: coins with a futures market.
export const IRAN_INDICATORS = [
  { id: "iran_power", fa: "قدرت خریدار حقیقی", en: "Buyer power" },
  { id: "iran_flow", fa: "ورود و خروج پول حقیقی", en: "Retail money flow" },
];
export const CRYPTO_INDICATORS = [
  { id: "flow_delta", fa: "دلتای حجم", en: "Volume delta", sub: "خرید تهاجمی منهای فروش تهاجمی در هر کندل" },
  { id: "flow_cvd", fa: "دلتای تجمعی حجم", en: "CVD", sub: "جمع دلتا از ابتدای بازه" },
  { id: "deriv_oi", fa: "موقعیت‌های باز", en: "Open interest", sub: "ارزش قراردادهای باز بازار آتی" },
  { id: "deriv_funding", fa: "نرخ فاندینگ", en: "Funding rate", sub: "هزینه‌ی نگه‌داری لانگ در برابر شورت" },
  { id: "deriv_ls", fa: "نسبت لانگ به شورت", en: "Long/short ratio", sub: "همه‌ی حساب‌ها و حساب‌های بزرگ" },
  { id: "deriv_taker", fa: "نسبت خرید به فروش تهاجمی", en: "Taker buy/sell", sub: "در بازار آتی" },
  { id: "deriv_liq", fa: "لیکوییدیشن‌ها", en: "Liquidations", sub: "بسته‌شدن اجباری لانگ و شورت" },
];
export const EXTERNAL_INDICATORS = [...IRAN_INDICATORS, ...CRYPTO_INDICATORS];
export const isIran = (k: string) => k.startsWith("iran_");
export const isCrypto = (k: string) => k.startsWith("flow_") || k.startsWith("deriv_");
export const isExternal = (k: string) => isIran(k) || isCrypto(k);
