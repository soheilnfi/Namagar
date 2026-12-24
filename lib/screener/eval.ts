// Visual screener (spec §6): metrics per symbol + nested AND/OR conditions.
import { z } from "zod";
import { rsi, sma } from "../chart/indicators";
import type { Candle } from "../market/types";
import { fsRatios } from "../tse/fundamental";

export const METRICS = {
  price: { fa: "قیمت", unit: "" },
  chg1d: { fa: "تغییر ۱ روزه", unit: "٪" },
  chg7d: { fa: "تغییر ۷ روزه", unit: "٪" },
  chg30d: { fa: "تغییر ۳۰ روزه", unit: "٪" },
  rsi14: { fa: "RSI ۱۴ روزه", unit: "" },
  distSma20: { fa: "فاصله از میانگین ۲۰", unit: "٪" },
  distSma50: { fa: "فاصله از میانگین ۵۰", unit: "٪" },
  distSma200: { fa: "فاصله از میانگین ۲۰۰", unit: "٪" },
  volRatio: { fa: "حجم به میانگین ۲۰ روز", unit: "×" },
  fromHigh52: { fa: "فاصله از سقف ۵۲ هفته", unit: "٪" },
  fromLow52: { fa: "فاصله از کف ۵۲ هفته", unit: "٪" },
  bubble: { fa: "حباب (سکه و طلا)", unit: "٪" },
  pe: { fa: "P/E (بورس)", unit: "" },
  valueB: { fa: "ارزش معاملات امروز (میلیارد تومان، بورس)", unit: "" },
  netInflowB: { fa: "ورود پول حقیقی (میلیارد تومان، بورس)", unit: "" },
  buyerPower: { fa: "قدرت خریدار حقیقی (بورس)", unit: "×" },
  indBuyShare: { fa: "سهم حقیقی از خرید (بورس)", unit: "٪" },
  queue: { fa: "صف (۱ خرید، ۱- فروش، ۰ بدون صف)", unit: "" },
  // from the latest published financial statements (Codal), with today's price
  pb: { fa: "P/B: قیمت به ارزش دفتری (بورس)", unit: "" },
  ps: { fa: "P/S: قیمت به فروش سالانه‌شده (بورس)", unit: "" },
  roe: { fa: "بازده حقوق مالکانه، ROE (بورس)", unit: "٪" },
  roa: { fa: "بازده دارایی‌ها، ROA (بورس)", unit: "٪" },
  netMargin: { fa: "حاشیه‌ی سود خالص (بورس)", unit: "٪" },
  opMargin: { fa: "حاشیه‌ی سود عملیاتی (بورس)", unit: "٪" },
  grossMargin: { fa: "حاشیه‌ی سود ناخالص (بورس)", unit: "٪" },
  debtEquity: { fa: "بدهی به حقوق مالکانه (بورس)", unit: "×" },
  fsAge: { fa: "روز گذشته از پایان دوره‌ی صورت مالی (بورس)", unit: "" },
} as const;
export type Metric = keyof typeof METRICS;
export type Metrics = Partial<Record<Metric, number>>;

export type Cond = { metric: Metric; op: ">" | "<"; value: number };
export type Group = { op: "and" | "or"; items: (Cond | Group)[] };
const CondS = z.object({ metric: z.enum(Object.keys(METRICS) as [Metric, ...Metric[]]), op: z.enum([">", "<"]), value: z.number().finite() });
export const GroupS: z.ZodType<Group> = z.lazy(() => z.object({ op: z.enum(["and", "or"]), items: z.array(z.union([CondS, GroupS])).max(40) }));

export const isGroup = (x: Cond | Group): x is Group => "items" in x;
export function countConds(g: Group, depth = 0): number {
  if (depth > 3) return Infinity; // nesting cap
  return g.items.reduce((n, x) => n + (isGroup(x) ? countConds(x, depth + 1) : 1), 0);
}
/** Missing metric → condition is false (e.g. bubble for a non-gold symbol). */
export function matches(g: Group, m: Metrics): boolean {
  if (!g.items.length) return true;
  const r = g.items.map((x) => (isGroup(x) ? matches(x, m) : m[x.metric] != null && (x.op === ">" ? m[x.metric]! > x.value : m[x.metric]! < x.value)));
  return g.op === "and" ? r.every(Boolean) : r.some(Boolean);
}

const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : NaN);
const fin = (n: number) => (Number.isFinite(n) ? n : undefined);
/** Metrics from daily candles (oldest first). */
export function computeMetrics(c: Candle[]): Metrics {
  if (c.length < 2) return {};
  const close = c.map((x) => x.c); const n = close.length; const last = close[n - 1];
  const back = (k: number) => (n > k ? close[n - 1 - k] : NaN);
  const s = (p: number) => sma(close, p)[n - 1];
  const vol = c.map((x) => x.v); const vAvg = n > 21 ? vol.slice(n - 21, n - 1).reduce((a, b) => a + b, 0) / 20 : NaN;
  const yr = c.slice(-365); const hi = Math.max(...yr.map((x) => x.h)); const lo = Math.min(...yr.map((x) => x.l));
  return {
    price: last, chg1d: fin(pct(last, back(1))), chg7d: fin(pct(last, back(7))), chg30d: fin(pct(last, back(30))),
    rsi14: fin(rsi(close, 14)[n - 1]), distSma20: fin(pct(last, s(20))), distSma50: fin(pct(last, s(50))), distSma200: fin(pct(last, s(200))),
    volRatio: vAvg ? fin(vol[n - 1] / vAvg) : undefined, fromHigh52: fin(pct(last, hi)), fromLow52: fin(pct(last, lo)),
  };
}

export const CATEGORIES: Record<string, string> = { inflow: "ورود پول", breakout: "شکست و حجم", value: "ارزندگی", trend: "روند", options: "آپشن", crypto: "رمزارز", other: "سایر" };
export const PRESETS: { id: string; fa: string; group: Group; cat: string; code?: string }[] = [
  { id: "oversold", cat: "trend", fa: "اشباع فروش (RSI زیر ۳۰)", group: { op: "and", items: [{ metric: "rsi14", op: "<", value: 30 }] } },
  { id: "overbought", cat: "trend", fa: "اشباع خرید (RSI بالای ۷۰)", group: { op: "and", items: [{ metric: "rsi14", op: ">", value: 70 }] } },
  { id: "uptrend", cat: "trend", fa: "روند صعودی (بالای میانگین ۵۰ و ۲۰۰)", group: { op: "and", items: [{ metric: "distSma50", op: ">", value: 0 }, { metric: "distSma200", op: ">", value: 0 }] } },
  { id: "near-high", cat: "breakout", fa: "نزدیک سقف سالانه (کمتر از ۵٪)", group: { op: "and", items: [{ metric: "fromHigh52", op: ">", value: -5 }] } },
  { id: "volume", cat: "breakout", fa: "حجم مشکوک (بیش از ۲ برابر میانگین)", group: { op: "and", items: [{ metric: "volRatio", op: ">", value: 2 }] } },
  { id: "low-bubble", cat: "value", fa: "سکه و طلای کم‌حباب (زیر ۳٪)", group: { op: "and", items: [{ metric: "bubble", op: "<", value: 3 }] } },
  { id: "tse-inflow", cat: "inflow", fa: "بورس: ورود پول حقیقی بیش از ۵ میلیارد و قدرت خریدار بالای ۱٫۵", group: { op: "and", items: [{ metric: "netInflowB", op: ">", value: 5 }, { metric: "buyerPower", op: ">", value: 1.5 }] } },
  { id: "tse-cheap", cat: "value", fa: "بورس: P/E زیر ۶ با ارزش معاملات بیش از ۱۰ میلیارد", group: { op: "and", items: [{ metric: "pe", op: "<", value: 6 }, { metric: "pe", op: ">", value: 0 }, { metric: "valueB", op: ">", value: 10 }] } },
  { id: "tse-break", cat: "breakout", fa: "بورس: آخرین قیمت بالای دیروز با حجم بیش از ۲ برابر و خرید حقیقی غالب", group: { op: "and", items: [] }, code: "(pl)>(py) && (volRatio>2 || tvol>2*bvol) && (ct.Buy_I_Volume)>(ct.Sell_I_Volume)" },
  { id: "tse-smart", cat: "inflow", fa: "بورس: سرانه‌ی خرید حقیقی بیش از ۲ برابر سرانه‌ی فروش", group: { op: "and", items: [] }, code: "(ct.Buy_CountI)>0 && (ct.Sell_CountI)>0 && ((ct.Buy_I_Volume)/(ct.Buy_CountI)) > 2*((ct.Sell_I_Volume)/(ct.Sell_CountI))" },
  { id: "tse-near-limit", cat: "breakout", fa: "بورس: نزدیک سقف مجاز (کمتر از ۱٪)", group: { op: "and", items: [] }, code: "tmax > 0 && (tmax - pl) / tmax < 0.01" },
  { id: "crypto-momo", cat: "crypto", fa: "رمزارز: رشد ۷ روزه بیش از ۱۰٪ و RSI زیر ۷۵", group: { op: "and", items: [{ metric: "chg7d", op: ">", value: 10 }, { metric: "rsi14", op: "<", value: 75 }] } },
  { id: "tse-buyq", cat: "inflow", fa: "بورس: صف خرید", group: { op: "and", items: [{ metric: "queue", op: ">", value: 0 }] } },
  { id: "tse-pb-roe", cat: "value", fa: "بورس: P/B زیر ۲ با ROE بالای ۲۵٪", group: { op: "and", items: [{ metric: "pb", op: "<", value: 2 }, { metric: "roe", op: ">", value: 25 }] } },
  { id: "tse-margin", cat: "value", fa: "بورس: حاشیه‌ی سود خالص بالای ۲۰٪ و بدهی کمتر از حقوق مالکانه", group: { op: "and", items: [{ metric: "netMargin", op: ">", value: 20 }, { metric: "debtEquity", op: "<", value: 1 }] } },
];

/** Metrics for a TSE stock from the market-watch snapshot (today's session; no candle history needed). */
export function tseMetrics(r: { close: number; closePct: number; pe: number | null; value: number; netIndividual: number; buyerPower: number | null; individualBuyShare: number; queue: "buy" | "sell" | null }): Metrics {
  return {
    price: r.close || undefined, chg1d: fin(r.closePct), pe: r.pe ?? undefined, valueB: r.value / 1e9, netInflowB: r.netIndividual / 1e9,
    buyerPower: r.buyerPower ?? undefined, indBuyShare: r.individualBuyShare || undefined, queue: r.queue === "buy" ? 1 : r.queue === "sell" ? -1 : 0,
  };
}


/**
 * Fundamental metrics of a Tehran stock: stored statement lines (toman) with a price (toman) and the number of shares.
 * `daySec` is the day the price belongs to, so the age of the statement is counted from that day.
 */
export function fundMetrics(f: Parameters<typeof fsRatios>[0] & { periodEnd: string }, price: number, shares: number, daySec: number): Metrics {
  const r = fsRatios(f, price, shares); const ok = (x: number | null) => (x != null && Number.isFinite(x) ? x : undefined);
  const age = Math.floor((daySec * 1000 - Date.parse(`${f.periodEnd}T00:00:00Z`)) / 86_400_000);
  const priced = price > 0 && shares > 0;
  return { pb: priced ? ok(r.pb) : undefined, ps: priced ? ok(r.ps) : undefined, roe: ok(r.roe), roa: ok(r.roa), netMargin: ok(r.netMargin), opMargin: ok(r.operatingMargin), grossMargin: ok(r.grossMargin),
    debtEquity: ok(r.debtToEquity), fsAge: Number.isFinite(age) && age >= 0 ? age : undefined };
}
