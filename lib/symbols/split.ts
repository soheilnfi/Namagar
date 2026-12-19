// Base and quote of a symbol id (also used by the round symbol icons).
const QUOTES = ["USDT", "USDC", "IRT", "USD", "BTC", "ETH"];

/** Base and quote of a symbol id (BTCUSDT → BTC/USDT, USDIRT → USD/IRT). */
export function splitSymbol(sym: string): [string, string | null] {
  const s = sym.toUpperCase().replace(/\.P$/, "");
  if (s.startsWith("TSE_")) return [s, null];
  for (const q of QUOTES) if (s.length > q.length && s.endsWith(q)) return [s.slice(0, -q.length), q];
  return [s, null];
}

