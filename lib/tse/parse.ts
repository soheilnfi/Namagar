// Parsers for tsetmc.com JSON (field names as served on 2026-12-19).
// All prices are converted from rial to toman (÷10) to match the rest of Namagar.
import { sectorName } from "./sectors";

export type Level = { bidQty: number; bidCount: number; bid: number; ask: number; askCount: number; askQty: number };
export type Stock = {
  insCode: string; symbol: string; name: string; kind: "stock" | "right" | "call" | "put" | "other"; market: "bourse" | "farabourse" | "other";
  sector: string; sectorName: string; last: number; close: number; yesterday: number; first: number; low: number; high: number;
  maxAllowed: number; minAllowed: number; volume: number; value: number; trades: number; shares: number; marketCap: number;
  eps: number | null; pe: number | null; lastPct: number; closePct: number; levels: Level[];
};
export type ClientType = { insCode: string; buyIVol: number; buyNVol: number; sellIVol: number; sellNVol: number; buyICount: number; buyNCount: number; sellICount: number; sellNCount: number };
export type ClientDay = ClientType & { date: string; buyIValue: number; sellIValue: number; buyNValue: number; sellNValue: number };
export type CodalLetter = { tracingNo: number; symbol: string; company: string; title: string; code: string; published: string; url: string; pdfUrl: string | null; hasHtml: boolean };

// 300 main board, 303 Farabourse, 309 base market, 313 small companies; 400, 403, 404 rights issues of the same boards
const KIND: Record<number, Stock["kind"]> = { 300: "stock", 303: "stock", 309: "stock", 313: "stock", 400: "right", 403: "right", 404: "right", 311: "call", 320: "call", 312: "put", 321: "put" };
const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
/** Normalise Arabic ي/ك used by tsetmc to Persian. */
export const fa = (s: string) => (s || "").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/\u00ad/g, "\u200c").trim();

type MwRow = Record<string, unknown> & { blDs?: { n: number; qmd: number; zmd: number; pmd: number; pmo: number; zmo: number; qmo: number }[] };
export function parseMarketWatch(json: { marketwatch: MwRow[] }): Stock[] {
  return json.marketwatch.map((r) => {
    const n = (k: string) => Number(r[k] ?? 0);
    const y = n("yVal"); const close = n("pcl") / 10, last = n("pdv") / 10, yesterday = n("py") / 10;
    const levels = [...(r.blDs ?? [])].sort((a, b) => a.n - b.n).map((l) => ({ bidQty: l.qmd, bidCount: l.zmd, bid: l.pmd / 10, ask: l.pmo / 10, askCount: l.zmo, askQty: l.qmo }));
    const pe = r.pe == null ? null : Number(r.pe);
    return {
      insCode: String(r.insCode), symbol: fa(String(r.lva)), name: fa(String(r.lvc)), kind: KIND[y] ?? "other",
      market: n("flow") === 1 ? "bourse" : n("flow") === 2 ? "farabourse" : "other",
      sector: String(r.csv ?? "").trim(), sectorName: sectorName(String(r.csv ?? "")),
      last, close, yesterday, first: n("pf") / 10, low: n("pmn") / 10, high: n("pmx") / 10,
      maxAllowed: n("pMax") / 10, minAllowed: n("pMin") / 10, volume: n("qtj"), value: n("qtc") / 10, trades: n("ztt"),
      shares: n("ztd"), marketCap: n("ztd") * close, eps: r.eps ? n("eps") / 10 : null, pe: Number.isFinite(pe) ? pe : null,
      lastPct: pct(last, yesterday), closePct: pct(close, yesterday), levels,
    };
  });
}

/** One instrument of the exchange, as listed in search. */
export type Listed = { insCode: string; symbol: string; name: string; kind: "stock" | "right" | "fund" | "bond" | "other"; market: "bourse" | "farabourse" | "other" };
const OTHER: Record<number, Listed["kind"]> = { 305: "fund", 315: "fund", 380: "fund", 301: "bond", 306: "bond", 706: "bond", 206: "bond", 208: "bond" };
/** The instruments of a market watch without its options, with today's traded value (toman). */
export function parseListed(json: { marketwatch: MwRow[] }): (Listed & { value: number })[] {
  return json.marketwatch.flatMap((r) => { const y = Number(r.yVal), k = KIND[y]; if (k === "call" || k === "put" || !r.insCode || !r.lva) return []; const f = Number(r.flow);
    return [{ insCode: String(r.insCode), symbol: fa(String(r.lva)), name: fa(String(r.lvc ?? "")), kind: (k as "stock" | "right" | undefined) ?? OTHER[y] ?? "other", market: f === 1 ? "bourse" as const : f === 2 ? "farabourse" as const : "other" as const, value: Number(r.qtc ?? 0) / 10 }]; });
}

type CtRow = Record<string, number | string>;
const ct = (r: CtRow): ClientType => ({
  insCode: String(r.insCode), buyIVol: +r.buy_I_Volume, buyNVol: +r.buy_N_Volume, sellIVol: +r.sell_I_Volume, sellNVol: +r.sell_N_Volume,
  buyICount: +(r.buy_CountI ?? r.buy_I_Count), buyNCount: +(r.buy_CountN ?? r.buy_N_Count), sellICount: +(r.sell_CountI ?? r.sell_I_Count), sellNCount: +(r.sell_CountN ?? r.sell_N_Count),
});
export const parseClientTypeAll = (j: { clientTypeAllDto: CtRow[] }) => new Map(j.clientTypeAllDto.map((r) => [String(r.insCode), ct(r)]));
export function parseClientHistory(j: { clientType: CtRow[] }): ClientDay[] {
  return j.clientType.map((r) => {
    const d = String(r.recDate);
    return { ...ct(r), date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, buyIValue: +r.buy_I_Value / 10, sellIValue: +r.sell_I_Value / 10, buyNValue: +r.buy_N_Value / 10, sellNValue: +r.sell_N_Value / 10 };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

/** Money-flow figures shown on the board (statistics, not claims about anyone's intent). */
export function flow(c: ClientType, price: number) {
  const perBuyI = c.buyICount ? (c.buyIVol * price) / c.buyICount : 0;
  const perSellI = c.sellICount ? (c.sellIVol * price) / c.sellICount : 0;
  return {
    netIndividual: (c.buyIVol - c.sellIVol) * price,          // toman entering via individuals
    buyerPower: perSellI ? perBuyI / perSellI : null,          // individual buy-per-capita ÷ sell-per-capita
    perBuyI, perSellI,
    individualBuyShare: c.buyIVol + c.buyNVol ? (c.buyIVol / (c.buyIVol + c.buyNVol)) * 100 : 0,
  };
}

type CodalRow = { TracingNo: number; Symbol: string; CompanyName: string; Title: string; LetterCode: string; PublishDateTime: string; Url: string; PdfUrl?: string; HasHtml: boolean };
export function parseCodal(j: { Letters: CodalRow[] }): CodalLetter[] {
  const abs = (u: string) => (u?.startsWith("http") ? u : `https://codal.ir${u?.startsWith("/") ? "" : "/"}${u}`);
  return (j.Letters || []).map((l) => ({
    tracingNo: l.TracingNo, symbol: fa(l.Symbol), company: fa(l.CompanyName), title: fa(l.Title), code: l.LetterCode, published: l.PublishDateTime,
    url: abs(l.Url), pdfUrl: l.PdfUrl ? abs(l.PdfUrl) : null, hasHtml: l.HasHtml,
  }));
}

/** "اختيارخ وبملت-1100-1405/11/21" → underlying, strike (toman), expiry (jalali y/m/d). Formats seen: 1405/11/21, 14051223, 05/11/14. */
export function parseOptionName(name: string): { underlying: string; strike: number; expiry: { y: number; m: number; d: number } } | null {
  const m = fa(name).replace(/^اختیار(خ|ف)\s*/, "").split("-").map((s) => s.trim());
  if (m.length < 3) return null;
  const strike = Number(m[1].replace(/[^\d.]/g, "")); const raw = m[2].replace(/[^\d/]/g, "");
  let y: number, mo: number, d: number;
  if (raw.includes("/")) { const p = raw.split("/").map(Number); [y, mo, d] = p; if (y < 100) y += 1400; }
  else if (raw.length === 8) { y = +raw.slice(0, 4); mo = +raw.slice(4, 6); d = +raw.slice(6, 8); }
  else if (raw.length === 6) { y = 1400 + +raw.slice(0, 2); mo = +raw.slice(2, 4); d = +raw.slice(4, 6); }
  else return null;
  if (!strike || !y || !mo || !d) return null;
  return { underlying: m[0], strike: strike / 10, expiry: { y, m: mo, d } };
}
