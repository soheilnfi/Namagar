// Crypto derivatives and order-flow figures from the exchange's public futures and spot statistics:
// open interest, funding, long/short ratios, taker buy/sell volume, and the aggressive buy/sell split of every bar.
// Everything is statistics the exchange publishes; nothing here says who traded.
import { findInstrument, INSTRUMENTS } from "./instruments";
import type { Timeframe } from "./types";

const FAPI = () => process.env.BINANCE_FAPI || "https://fapi.binance.com";
const SPOT = () => process.env.BINANCE_API || "https://data-api.binance.vision";

/** The futures/spot ticker behind a symbol, when its global price comes from Binance. */
export const binanceTicker = (symbol: string) => { const i = findInstrument(symbol); const s = i?.sources[0]; return i && s?.provider === "binance" ? s.ticker : null; };
/** Tickers the futures API refused: spot-only coins have no open interest or funding. Asked again after a day. */
const noFutures = new Map<string, number>();
export const hasFutures = (ticker: string) => !(Date.now() - (noFutures.get(ticker) ?? 0) < 86_400_000);
/** Our crypto symbols that have a futures market. `only` (the admin's list, by our symbol or the exchange's ticker)
 *  narrows it; an empty list means all of them. */
export const derivSymbols = (only: string[] = []) => INSTRUMENTS.filter((i) => i.sources[0]?.provider === "binance" && i.market === "crypto" && hasFutures(i.sources[0].ticker)
  && (!only.length || only.includes(i.symbol) || only.includes(i.sources[0].ticker)));

/** Statistics periods the exchange offers; a chart timeframe maps to the nearest one. */
export type Period = "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "6h" | "12h" | "1d";
export const PERIODS: Period[] = ["5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d"];
export const periodOf = (tf: Timeframe): Period => (tf === "1m" || tf === "3m" ? "5m" : tf === "1D" || tf === "1W" || tf === "1M" ? "1d" : (tf as Period));
export const PERIOD_SEC: Record<Period, number> = { "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "2h": 7200, "4h": 14400, "6h": 21600, "12h": 43200, "1d": 86400 };

const cache = new Map<string, { at: number; v: unknown }>();
async function get<T>(url: string, ttl = 60_000): Promise<T> {
  const h = cache.get(url); if (h && Date.now() - h.at < ttl) return h.v as T;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!r.ok) { if (r.status === 400 && url.startsWith(FAPI())) { const t = new URL(url).searchParams.get("symbol"); if (t) noFutures.set(t, Date.now()); } throw new Error(`binance ${r.status}`); }
  const v = (await r.json()) as T; if (cache.size > 400) cache.clear(); cache.set(url, { at: Date.now(), v }); return v;
}
const sec = (ms: number) => Math.floor(ms / 1000);

export type OiPoint = { t: number; oi: number; usd: number };
export const parseOi = (rows: { sumOpenInterest: string; sumOpenInterestValue: string; timestamp: number }[]): OiPoint[] => rows.map((r) => ({ t: sec(r.timestamp), oi: +r.sumOpenInterest, usd: +r.sumOpenInterestValue }));
export type RatioPoint = { t: number; ratio: number; long: number };
export const parseRatio = (rows: { longShortRatio: string; longAccount: string; timestamp: number }[]): RatioPoint[] => rows.map((r) => ({ t: sec(r.timestamp), ratio: +r.longShortRatio, long: +r.longAccount * 100 }));
export type TakerPoint = { t: number; ratio: number; buy: number; sell: number };
export const parseTaker = (rows: { buySellRatio: string; buyVol: string; sellVol: string; timestamp: number }[]): TakerPoint[] => rows.map((r) => ({ t: sec(r.timestamp), ratio: +r.buySellRatio, buy: +r.buyVol, sell: +r.sellVol }));
export type FundingPoint = { t: number; pct: number };
/** Funding times carry a millisecond or two of jitter: rounded to the minute so they line up with bars. */
export const parseFunding = (rows: { fundingTime: number; fundingRate: string }[]): FundingPoint[] => rows.map((r) => ({ t: Math.round(r.fundingTime / 60000) * 60, pct: +r.fundingRate * 100 }));

const q = (t: string, p: Period, n: number) => `symbol=${encodeURIComponent(t)}&period=${p}&limit=${Math.min(500, n)}`;
export const oiHistory = async (t: string, p: Period, n = 300) => parseOi(await get(`${FAPI()}/futures/data/openInterestHist?${q(t, p, n)}`));
export const lsRatio = async (t: string, p: Period, n = 300) => parseRatio(await get(`${FAPI()}/futures/data/globalLongShortAccountRatio?${q(t, p, n)}`));
export const topRatio = async (t: string, p: Period, n = 300) => parseRatio(await get(`${FAPI()}/futures/data/topLongShortPositionRatio?${q(t, p, n)}`));
export const takerRatio = async (t: string, p: Period, n = 300) => parseTaker(await get(`${FAPI()}/futures/data/takerlongshortRatio?${q(t, p, n)}`));
export const fundingHistory = async (t: string, n = 300) => parseFunding(await get(`${FAPI()}/fapi/v1/fundingRate?symbol=${encodeURIComponent(t)}&limit=${Math.min(1000, n)}`, 300_000));

export type Premium = { mark: number; index: number; fundingPct: number; nextFunding: number; basisPct: number };
export function parsePremium(j: { markPrice: string; indexPrice: string; lastFundingRate: string; nextFundingTime: number }): Premium {
  const mark = +j.markPrice, index = +j.indexPrice;
  return { mark, index, fundingPct: +j.lastFundingRate * 100, nextFunding: sec(j.nextFundingTime), basisPct: index ? ((mark - index) / index) * 100 : 0 };
}
export const premium = async (t: string) => parsePremium(await get(`${FAPI()}/fapi/v1/premiumIndex?symbol=${encodeURIComponent(t)}`, 15_000));
export const openInterest = async (t: string) => +(await get<{ openInterest: string }>(`${FAPI()}/fapi/v1/openInterest?symbol=${encodeURIComponent(t)}`, 15_000)).openInterest;
/** Funding paid per year at the current rate (three payments a day), in percent. */
export const fundingYearly = (pct: number, perDay = 3) => pct * perDay * 365;

// ---------- aggressive buy / sell volume of each bar ----------
const KL: Record<Timeframe, string> = { "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "2h": "2h", "4h": "4h", "6h": "6h", "12h": "12h", "1D": "1d", "1W": "1w", "1M": "1M" };
export type FlowBar = { t: number; o: number; h: number; l: number; c: number; v: number; buy: number };
/** Each kline carries the volume bought by takers (market buyers); the rest was sold into the bid. */
export const parseFlow = (rows: (string | number)[][]): FlowBar[] => rows.map((r) => ({ t: sec(+r[0]), o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5], buy: +r[9] }));
export async function flowBars(ticker: string, interval: string, limit: number, endMs?: number): Promise<FlowBar[]> {
  return parseFlow(await get(`${SPOT()}/api/v3/klines?symbol=${encodeURIComponent(ticker)}&interval=${interval}&limit=${Math.min(1000, limit)}${endMs ? `&endTime=${endMs}` : ""}`, endMs ? 600_000 : 10_000));
}
export const flowOf = (ticker: string, tf: Timeframe, limit = 500) => flowBars(ticker, KL[tf], limit);
/** Delta (buy − sell) of each bar and its running total. */
export function cvd(bars: Pick<FlowBar, "v" | "buy">[]) { let c = 0; const delta = bars.map((b) => 2 * b.buy - b.v); return { delta, cum: delta.map((d) => (c += d)) }; }

// ---------- liquidations ----------
/** A forced order from the liquidation stream. SELL closes a long, BUY closes a short. */
export type ForceOrder = { o: { s: string; S: "BUY" | "SELL"; q: string; z?: string; ap?: string; p: string; T: number } };
export function liqOf(e: ForceOrder) {
  const qty = +(e.o.z || e.o.q), price = +(e.o.ap || e.o.p) || +e.o.p; const usd = qty * price;
  return { symbol: e.o.s, side: e.o.S === "SELL" ? ("long" as const) : ("short" as const), usd, t: Math.floor(e.o.T / 300_000) * 300 };
}
