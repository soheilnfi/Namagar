// Crypto market map: the most traded coins of the global spot market, from the exchange's public 24-hour statistics.
// The exchange publishes no market capitalisation, so a coin's weight here is the dollar value traded in 24 hours.
export type Ticker24 = { symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume: string; highPrice: string; lowPrice: string; count?: number };
export type Coin = { base: string; ticker: string; last: number; pct: number; quoteVol: number; high: number; low: number };

/** Dollar- and euro-pegged tokens and fiat currencies: their "change" is noise and their volume would dwarf real coins. */
const PEGGED = new Set(["USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD", "USD1", "USDE", "USDS", "RLUSD", "XUSD", "RWUSD", "BFUSD", "FRAX", "PYUSD", "USDD", "SUSD", "UST", "USTC", "AEUR", "EURI", "EURC",
  "EUR", "GBP", "TRY", "BRL", "AUD", "JPY", "ARS", "MXN", "PLN", "RON", "UAH", "ZAR", "CZK", "COP", "IDR", "NGN", "RUB"]);
/** The same coin under another wrapper: counted once, under the coin itself. */
const WRAPPED = new Set(["WBTC", "WBETH", "BNSOL", "WETH", "WBNB"]);
/**
 * Tokenised shares and funds are listed beside coins as "<stock ticker>B" (NVDAB, QQQB, …), well over a hundred of
 * them, and the exchange's statistics carry no flag for them. Every base ending in B is therefore treated as one,
 * except the coins named here; a new coin whose name ends in B stays off the map until it is added.
 */
const COINS_ENDING_B = new Set(["BNB", "DGB", "TRB", "CKB", "SHIB", "MOB", "PHB", "VIB", "AMB", "ARB", "BB", "YB", "ORB", "KUB", "FLOKIB"]);
const tokenised = (base: string) => base.endsWith("B") && !COINS_ENDING_B.has(base);
/** Leveraged tokens: "BTC3L", or a major coin followed by UP/DOWN/BULL/BEAR (a plain suffix test would drop coins like SYRUP). */
const LEVERAGED = /^[A-Z]{2,6}\d[LS]$|^(BTC|ETH|BNB|XRP|ADA|SOL|DOT|LINK|LTC|TRX|EOS|XLM|UNI|AAVE|SUSHI|FIL|BCH|XTZ|YFI|SXP|1INCH)(UP|DOWN|BULL|BEAR)$/;
/** A token held at one dollar: priced within 3% of 1 and moved less than 1% all day. */
const pinned = (c: Coin) => Math.abs(c.last - 1) < 0.03 && c.last > 0 && (c.high - c.low) / c.last < 0.01;

/** USDT pairs that are real coins, most traded first. */
export function pickCoins(rows: Ticker24[], n = 80): Coin[] {
  const out: Coin[] = [];
  for (const r of rows) {
    if (!r.symbol.endsWith("USDT")) continue; const base = r.symbol.slice(0, -4);
    if (!/^[A-Z0-9]{1,12}$/.test(base) || PEGGED.has(base) || WRAPPED.has(base) || tokenised(base) || LEVERAGED.test(base)) continue;
    const c: Coin = { base, ticker: r.symbol, last: +r.lastPrice, pct: +r.priceChangePercent, quoteVol: +r.quoteVolume, high: +r.highPrice, low: +r.lowPrice };
    if (!(c.last > 0) || !(c.quoteVol > 0) || !Number.isFinite(c.pct) || pinned(c)) continue;
    out.push(c);
  }
  return out.sort((a, b) => b.quoteVol - a.quoteVol).slice(0, n);
}
/** Breadth of the picked coins: how many rose and fell, the median change, and the change weighted by value traded. */
export function mapStats(coins: Coin[]) {
  const up = coins.filter((c) => c.pct > 0).length, down = coins.filter((c) => c.pct < 0).length;
  const s = coins.map((c) => c.pct).sort((a, b) => a - b); const m = s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
  const vol = coins.reduce((a, c) => a + c.quoteVol, 0);
  return { n: coins.length, up, down, medianPct: m, weightedPct: vol ? coins.reduce((a, c) => a + c.pct * c.quoteVol, 0) / vol : 0, quoteVol: vol };
}

const HOST = () => process.env.BINANCE_API || "https://data-api.binance.vision";
let held: { at: number; rows: Ticker24[] } | null = null;
/** The whole board is one large response (thousands of pairs): kept for 30 seconds for everyone. */
export async function tickers24(): Promise<Ticker24[]> {
  if (held && Date.now() - held.at < 30_000) return held.rows;
  const r = await fetch(`${HOST()}/api/v3/ticker/24hr`, { signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (!r.ok) throw new Error(`binance ${r.status}`);
  const rows = (await r.json()) as Ticker24[]; held = { at: Date.now(), rows }; return rows;
}
