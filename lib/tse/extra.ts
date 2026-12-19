// Parsers for the rest of tsetmc's public JSON (field names as served on 2026-12-19):
// shareholders, instrument info, indices, trades, funds and bonds. Prices rial → toman (÷10).
import { fa } from "./parse";
import { jalaliToGregorian } from "./jalali";

export type Holder = { name: string; shares: number; pct: number; change: number };
export function parseShareholders(j: { shareHolder?: Record<string, unknown>[] }): Holder[] {
  return (j.shareHolder ?? []).map((h) => ({ name: fa(String(h.shareHolderName)).replace(/\s+/g, " "), shares: Number(h.numberOfShares), pct: Number(h.perOfShares), change: Number(h.changeAmount) || 0 }))
    .sort((a, b) => b.pct - a.pct);
}

export type InstrumentInfo = { totalShares: number; baseVol: number; minWeek: number; maxWeek: number; minYear: number; maxYear: number; avgVol3m: number; sectorPE: number | null; estimatedEPS: number | null; board: string; market: string; isin: string; latin: string };
export function parseInstrumentInfo(j: { instrumentInfo: Record<string, unknown> & { eps?: Record<string, unknown>; } }): InstrumentInfo {
  const i = j.instrumentInfo; const n = (k: string) => Number(i[k] ?? 0);
  const est = i.eps?.estimatedEPS; const spe = i.eps?.sectorPE;
  return {
    totalShares: n("zTitad"), baseVol: n("baseVol"), minWeek: n("minWeek") / 10, maxWeek: n("maxWeek") / 10, minYear: n("minYear") / 10, maxYear: n("maxYear") / 10,
    avgVol3m: n("qTotTran5JAvg"), sectorPE: spe == null ? null : Number(spe), estimatedEPS: est == null || est === "" ? null : Number(est) / 10,
    board: fa(String(i.cgrValCotTitle ?? "")), market: fa(String(i.flowTitle ?? "")), isin: String(i.cIsin ?? ""), latin: String(i.lVal18 ?? ""),
  };
}

export type IndexRow = { insCode: string; name: string; value: number; change: number; changePct: number; high: number; low: number };
export function parseIndices(j: { indexB1: Record<string, unknown>[] }): IndexRow[] {
  return j.indexB1.map((x) => ({
    insCode: String(x.insCode), name: fa(String(x.lVal30 ?? "")).replace(/^(\d+)\s*-?\s*/, ""), value: Number(x.xDrNivJIdx004),
    change: Number(x.indexChange), changePct: Number(x.xVarIdxJRfV), high: Number(x.xPhNivJIdx004), low: Number(x.xPbNivJIdx004),
  }));
}
/** Intraday points of one index: [unix seconds, value]. hEven is HHMMSS Tehran time. */
export function parseIndexIntraday(j: { indexB1: Record<string, unknown>[] }): { t: number; v: number }[] {
  return j.indexB1.map((x) => {
    const d = String(x.dEven), h = String(x.hEven).padStart(6, "0");
    const t = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), +h.slice(0, 2), +h.slice(2, 4), +h.slice(4, 6)) / 1000 - 3.5 * 3600;
    return { t, v: Number(x.xDrNivJIdx004) };
  }).filter((p) => p.v > 0).sort((a, b) => a.t - b.t);
}

export type Trade = { n: number; time: string; qty: number; price: number; canceled: boolean };
export function parseTrades(j: { trade?: Record<string, unknown>[] }): Trade[] {
  return (j.trade ?? []).map((t) => {
    const h = String(t.hEven ?? "").padStart(6, "0");
    return { n: Number(t.nTran), time: `${h.slice(0, 2)}:${h.slice(2, 4)}:${h.slice(4, 6)}`, qty: Number(t.qTitTran), price: Number(t.pTran) / 10, canceled: Number(t.canceled) === 1 };
  }).sort((a, b) => b.n - a.n);
}
/** Trades at least `mult` times the day's average size: a statistic, not a claim about who traded. */
export function largeTrades(ts: Trade[], mult = 5) {
  const ok = ts.filter((t) => !t.canceled); if (!ok.length) return [];
  const avg = ok.reduce((a, t) => a + t.qty, 0) / ok.length;
  return ok.filter((t) => t.qty >= avg * mult);
}

// ---------- funds ----------
export type FundKind = "equity" | "fixed" | "mixed" | "gold" | "commodity" | "leveraged" | "sector" | "index" | "realestate" | "project" | "other";
export const FUND_FA: Record<FundKind, string> = { equity: "سهامی", fixed: "درآمد ثابت", mixed: "مختلط", gold: "طلا", commodity: "کالایی", leveraged: "اهرمی", sector: "بخشی", index: "شاخصی", realestate: "املاک", project: "پروژه", other: "سایر" };
export function fundKind(name: string, yVal: number): FundKind {
  const s = fa(name);
  if (/اهرم/.test(s)) return "leveraged";
  if (/طلا|زر|مسکوک|کهربا|گوهر|عیار/.test(s)) return "gold";
  if (/املاک|مستغلات/.test(s)) return "realestate";
  if (/پروژه/.test(s)) return "project";
  if (yVal === 380 || yVal === 315 || /کالا/.test(s)) return "commodity";
  if (/ثابت|درآمد|-د$|اعتماد|اندوخته|سپر|امین|کمند/.test(s)) return "fixed";
  if (/مختلط|-م$/.test(s)) return "mixed";
  if (/شاخص/.test(s)) return "index";
  if (/بخشی|صنایع/.test(s)) return "sector";
  if (/سهام|-س$|سهامی/.test(s)) return "equity";
  return "other";
}
export type Fund = { insCode: string; symbol: string; name: string; kind: FundKind; close: number; last: number; nav: number; bubble: number | null; value: number; volume: number; closePct: number };
const FUND_Y = new Set([305, 380, 315]);
type MwRow = Record<string, unknown>;
export function parseFunds(j: { marketwatch: MwRow[] }): Fund[] {
  return j.marketwatch.filter((r) => FUND_Y.has(Number(r.yVal))).map((r) => {
    const close = Number(r.pcl) / 10, nav = Number(r.pRedTran) / 10, py = Number(r.py) / 10;
    return {
      insCode: String(r.insCode), symbol: fa(String(r.lva)), name: fa(String(r.lvc)), kind: fundKind(String(r.lvc), Number(r.yVal)),
      close, last: Number(r.pdv) / 10, nav, bubble: nav > 0 && close > 0 ? (close / nav - 1) * 100 : null,
      value: Number(r.qtc) / 10, volume: Number(r.qtj), closePct: py ? (close / py - 1) * 100 : 0,
    };
  });
}

// ---------- bonds ----------
export type Bond = { insCode: string; symbol: string; name: string; type: string; price: number; face: number; maturity: string | null; days: number | null; couponPct: number | null; couponMonths: number | null; ytm: number | null; currentYield: number | null; value: number };
const BOND_Y: Record<number, string> = { 301: "مشارکت", 306: "مرابحه/اجاره شرکتی", 706: "مرابحه عام دولت", 206: "صکوک", 208: "صکوک" };
/** Maturity from the instrument name: 8 digits (14080208) or 6 digits (080807 → 1408/08/07). */
export function bondMaturity(name: string): { y: number; m: number; d: number } | null {
  const m = /(14\d{6})(?!\d)/.exec(name) ?? /(?<!\d)(0\d{5})(?!\d)/.exec(name); if (!m) return null;
  const s = m[1].length === 8 ? m[1] : `14${m[1]}`;
  const y = +s.slice(0, 4), mo = +s.slice(4, 6), d = +s.slice(6, 8);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? { y, m: mo, d } : null;
}
/** "3ماهه23%" / "3 ماهه 20.5%" → coupon every 3 months at 23% a year. */
export function bondCoupon(name: string): { months: number; pct: number } | null {
  const m = /(\d+)\s*ماهه\s*([\d.]+)\s*%/.exec(fa(name)); return m ? { months: +m[1], pct: +m[2] } : null;
}
/** Annual effective yield to maturity. Zero-coupon: (F/P)^(365/d) − 1. With coupons: bisection on
 *  price = Σ CF/(1+y)^(t/365), cash flows every `months` back from maturity (accrued interest ignored). */
export function ytm(price: number, face: number, days: number, coupon?: { months: number; pct: number } | null): number | null {
  if (!(price > 0) || !(days > 0)) return null;
  if (!coupon) return (Math.pow(face / price, 365 / days) - 1) * 100;
  const step = (coupon.months * 365) / 12; const c = (face * coupon.pct) / 100 * (coupon.months / 12);
  const flows: [number, number][] = []; for (let t = days; t > 0; t -= step) flows.push([t, c + (t === days ? face : 0)]);
  const pv = (y: number) => flows.reduce((a, [t, cf]) => a + cf / Math.pow(1 + y, t / 365), 0);
  let lo = -0.5, hi = 5; if (pv(lo) < price || pv(hi) > price) return null;
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (pv(mid) > price) lo = mid; else hi = mid; }
  return ((lo + hi) / 2) * 100;
}
export function parseBonds(j: { marketwatch: MwRow[] }, now = Date.now()): Bond[] {
  return j.marketwatch.filter((r) => BOND_Y[Number(r.yVal)]).map((r) => {
    const name = fa(String(r.lvc)); const y = Number(r.yVal);
    const price = (Number(r.pcl) || Number(r.pdv)) / 10; const face = 100_000;
    const mat = bondMaturity(name); const days = mat ? Math.ceil((jalaliToGregorian(mat.y, mat.m, mat.d).getTime() - now) / 86_400_000) : null;
    const cp = bondCoupon(name);
    // only compute a yield we can stand behind: maturity and coupon both stated in the name
    const ok = days != null && days > 0 && !!cp;
    return {
      insCode: String(r.insCode), symbol: fa(String(r.lva)), name, type: BOND_Y[y], price, face,
      maturity: mat ? `${mat.y}/${String(mat.m).padStart(2, "0")}/${String(mat.d).padStart(2, "0")}` : null, days,
      couponPct: cp?.pct ?? null, couponMonths: cp?.months ?? null,
      ytm: ok ? ytm(price, face, days!, cp) : null,
      // annual coupon ÷ price: needs no maturity date
      currentYield: cp && price > 0 ? (face * cp.pct) / price : null, value: Number(r.qtc) / 10,
    };
  });
}

// ---------- price adjustment and capital changes ----------
// Field names as served by GetPriceAdjustList / GetInstrumentShareChange (seen 2026-12-19).
export type Adjust = { date: number; adjusted: number; raw: number }; // date: yyyymmdd (Gregorian)
export function parseAdjust(j: { priceAdjust?: Record<string, unknown>[] }): Adjust[] {
  return (j.priceAdjust ?? []).map((a) => ({ date: Number(a.dEven), adjusted: Number(a.pClosing), raw: Number(a.pClosingNotAdjusted) }))
    .filter((a) => a.date > 0 && a.adjusted > 0 && a.raw > 0).sort((a, b) => a.date - b.date);
}
/** Back-adjust daily bars for dividends and capital increases: every bar before an event is scaled by
 *  adjusted/raw of that event (factors multiply across events). Volume is scaled inversely. */
export function applyAdjust<T extends { t: number; o: number; h: number; l: number; c: number; v: number }>(bars: T[], adj: Adjust[]): T[] {
  if (!adj.length) return bars;
  const ymd = (t: number) => { const d = new Date(t * 1000); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); };
  return bars.map((b) => {
    const day = ymd(b.t); let f = 1;
    for (const a of adj) if (day < a.date) f *= a.adjusted / a.raw;
    return f === 1 ? b : { ...b, o: b.o * f, h: b.h * f, l: b.l * f, c: b.c * f, v: b.v / f };
  });
}
export type ShareChange = { date: string; before: number; after: number; pct: number };
export function parseShareChanges(j: { instrumentShareChange?: Record<string, unknown>[] }): ShareChange[] {
  return (j.instrumentShareChange ?? []).map((x) => {
    const d = String(x.dEven); const before = Number(x.numberOfShareOld), after = Number(x.numberOfShareNew);
    return { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, before, after, pct: before ? (after / before - 1) * 100 : 0 };
  }).sort((a, b) => b.date.localeCompare(a.date));
}
