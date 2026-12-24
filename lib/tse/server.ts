import { settingSync } from "../server/settings";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseMarketWatch, parseListed, parseClientTypeAll, parseClientHistory, parseCodal, parseOptionName, flow, type Stock, type ClientType, type ClientDay, type CodalLetter } from "./parse";
import { jalaliToGregorian } from "./jalali";
import { parseShareChanges, type ShareChange } from "./extra";
import { parseShareholders, parseInstrumentInfo, parseIndices, parseIndexIntraday, parseTrades, parseFunds, parseBonds, type Holder, type InstrumentInfo, type IndexRow, type Trade, type Fund, type Bond } from "./extra";
import { extractDatasource, sheetGrid, monthlySales, type Datasource, type Statements } from "./fundamental";
import { tseNames } from "../market/instruments";

// tsetmc and Codal answer only from Iranian IPs. In development on a non-Iranian
// network set TSE_SAMPLE=1 to serve the recorded responses in data/tse-sample.
const SAMPLE = process.env.TSE_SAMPLE === "1" && process.env.NODE_ENV !== "production";
const BASE = process.env.TSETMC_API || "https://cdn.tsetmc.com";
const CODAL = process.env.CODAL_API || "https://search.codal.ir";
const UA = { "User-Agent": "Mozilla/5.0 (Namagar)" };

const sampleFile = (f: string) => readFile(path.join(process.cwd(), "data/tse-sample", f), "utf8");
async function get<T>(url: string, sample: string, timeout = 15000): Promise<T> {
  if (SAMPLE) return JSON.parse(await sampleFile(sample));
  const r = await fetch(url, { signal: AbortSignal.timeout(timeout), cache: "no-store", headers: UA });
  if (!r.ok) throw new Error(`upstream ${r.status}`);
  return r.json() as Promise<T>;
}

/** Trading session (hours, days and holidays are set in the admin panel; default 08:45–12:40 Tehran, Saturday–Wednesday). */
export function marketOpen(d = new Date()) {
  const m0 = settingSync("market");
  const t = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Tehran" }));
  const ymd = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  if (!m0.tseDays.includes(t.getDay()) || m0.holidays.includes(ymd)) return false;
  const hm = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + (m || 0); };
  const m = t.getHours() * 60 + t.getMinutes();
  return m >= hm(m0.tseOpen) && m <= hm(m0.tseClose);
}

export type Row = Stock & ClientType & ReturnType<typeof flow>;
type Snap = { at: number; rows: Row[]; bySymbol: Map<string, Row>; byCode: Map<string, Row> };
let snap: Snap | null = null; let inflight: Promise<Snap> | null = null;

/** Whole-market snapshot (all instruments + individual/institutional split). Cached 20 s while open, 5 min otherwise. */
export async function watch(): Promise<Snap> {
  const ttl = marketOpen() ? 20_000 : 300_000;
  if (snap && Date.now() - snap.at < ttl) return snap;
  if (inflight) return inflight;
  inflight = (async () => {
    const q = "market=0&industrialGroup=&paperTypes%5B0%5D=1&paperTypes%5B1%5D=2&paperTypes%5B2%5D=6&showTraded=false&withBestLimits=true&hEven=0&RefID=0";
    const [mw, ct] = await Promise.all([
      get<{ marketwatch: Record<string, unknown>[] }>(`${BASE}/api/ClosingPrice/GetMarketWatch?${q}`, "marketwatch.json", 25000),
      get<{ clientTypeAllDto: Record<string, number | string>[] }>(`${BASE}/api/ClientType/GetClientTypeAll`, "clienttype-all.json", 25000).catch(() => ({ clientTypeAllDto: [] })),
    ]);
    const cts = parseClientTypeAll(ct);
    const empty: ClientType = { insCode: "", buyIVol: 0, buyNVol: 0, sellIVol: 0, sellNVol: 0, buyICount: 0, buyNCount: 0, sellICount: 0, sellNCount: 0 };
    const rows: Row[] = parseMarketWatch(mw as never).map((s) => {
      const c = cts.get(s.insCode) ?? { ...empty, insCode: s.insCode };
      return { ...s, ...c, ...flow(c, s.close || s.last) };
    });
    for (const r of rows) tseNames.set(r.insCode, `${r.symbol} — ${r.name}`);
    const s: Snap = { at: Date.now(), rows, bySymbol: new Map(rows.map((r) => [r.symbol, r])), byCode: new Map(rows.map((r) => [r.insCode, r])) };
    snap = s; return s;
  })().finally(() => { inflight = null; });
  return inflight;
}

const histCache = new Map<string, { at: number; v: ClientDay[] }>();
export async function clientHistory(insCode: string): Promise<ClientDay[]> {
  const h = histCache.get(insCode); if (h && Date.now() - h.at < 3_600_000) return h.v;
  const v = parseClientHistory(await get(`${BASE}/api/ClientType/GetClientTypeHistory/${encodeURIComponent(insCode)}`, `clienttype-history-${SAMPLE ? "46348559193224090" : insCode}.json`)).slice(-120);
  histCache.set(insCode, { at: Date.now(), v }); return v;
}

const codalCache = new Map<string, { at: number; v: CodalLetter[] }>();
/** Latest Codal announcements, optionally for one symbol. Cached 5 min. */
export async function codal(symbol?: string, page = 1): Promise<CodalLetter[]> {
  const k = `${symbol ?? ""}|${page}`; const h = codalCache.get(k); if (h && Date.now() - h.at < 300_000) return h.v;
  const qs = new URLSearchParams({ PageNumber: String(page), search: "true", Audit: "true", Childs: "true", Mains: "true", NotAudited: "true", Consolidatable: "true", NotConsolidatable: "true", Publisher: "false", Length: "-1", LetterType: "-1", Category: "-1", CompanyState: "-1", CompanyType: "-1", AuditorRef: "-1", TracingNo: "-1" });
  if (symbol) { qs.set("Symbol", symbol); qs.set("Childs", "false"); } // own letters only, not subsidiaries
  let v = parseCodal(await get(`${CODAL}/api/search/v2/q?${qs}`, "codal-foolad.json"));
  if (SAMPLE && symbol && symbol !== "فولاد") v = [];
  codalCache.set(k, { at: Date.now(), v }); if (codalCache.size > 500) codalCache.clear();
  return v;
}

export type OptionRow = Row & { type: "call" | "put"; underlying: string; strike: number; expiry: string; days: number; contractSize: number };
/** All option contracts on the market with parsed strike/expiry. Contract size is 1000 shares (TSE standard). */
export async function options(): Promise<{ rows: OptionRow[]; at: number }> {
  const s = await watch(); const now = Date.now();
  const rows: OptionRow[] = [];
  for (const r of s.rows) {
    if (r.kind !== "call" && r.kind !== "put") continue;
    const p = parseOptionName(r.name); if (!p) continue;
    const exp = jalaliToGregorian(p.expiry.y, p.expiry.m, p.expiry.d);
    const days = Math.ceil((exp.getTime() + 12.5 * 3600_000 - now) / 86_400_000);
    if (days < 0) continue;
    rows.push({ ...r, type: r.kind, underlying: p.underlying, strike: p.strike, expiry: `${p.expiry.y}/${String(p.expiry.m).padStart(2, "0")}/${String(p.expiry.d).padStart(2, "0")}`, days, contractSize: 1000 });
  }
  return { rows, at: s.at };
}

/** Buy queue: best ask empty and best bid at the upper limit; sell queue: the mirror. */
export function queueOf(r: Pick<Row, "levels" | "maxAllowed" | "minAllowed">): "buy" | "sell" | null {
  const l = r.levels[0]; if (!l) return null;
  if (l.ask === 0 && r.maxAllowed > 0 && l.bid >= r.maxAllowed) return "buy";
  if (l.bid === 0 && r.minAllowed > 0 && l.ask > 0 && l.ask <= r.minAllowed) return "sell";
  return null;
}
export function breadth(rows: Row[]) {
  const st = rows.filter((r) => r.kind === "stock" && r.trades > 0);
  const tot = (f: (r: Row) => number) => st.reduce((a, r) => a + f(r), 0);
  return {
    count: st.length, up: st.filter((r) => r.closePct > 0).length, down: st.filter((r) => r.closePct < 0).length,
    buyQueue: st.filter((r) => queueOf(r) === "buy").length,
    sellQueue: st.filter((r) => queueOf(r) === "sell").length,
    value: tot((r) => r.value), netIndividual: tot((r) => r.netIndividual),
  };
}
export function sectors(rows: Row[]) {
  const m = new Map<string, { sector: string; name: string; value: number; netIndividual: number; cap: number; wChange: number; n: number }>();
  for (const r of rows) {
    if (r.kind !== "stock" || !r.trades) continue;
    const s = m.get(r.sector) ?? { sector: r.sector, name: r.sectorName, value: 0, netIndividual: 0, cap: 0, wChange: 0, n: 0 };
    s.value += r.value; s.netIndividual += r.netIndividual; s.cap += r.marketCap; s.wChange += r.closePct * r.marketCap; s.n++;
    m.set(r.sector, s);
  }
  return [...m.values()].map((s) => ({ ...s, changePct: s.cap ? s.wChange / s.cap : 0 })).sort((a, b) => b.value - a.value);
}

/** Small per-key TTL cache with in-flight dedupe, bounded in size. */
function cached<T>(ttl: (v: T) => number, max = 500) {
  const m = new Map<string, { at: number; v: T }>(); const fl = new Map<string, Promise<T>>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const h = m.get(key); if (h && Date.now() - h.at < ttl(h.v)) return Promise.resolve(h.v);
    const f = fl.get(key); if (f) return f;
    const p = load().then((v) => { if (m.size >= max) m.clear(); m.set(key, { at: Date.now(), v }); return v; }).finally(() => fl.delete(key));
    fl.set(key, p); return p;
  };
}
const live = () => (marketOpen() ? 20_000 : 300_000);
const sampleCode = (c: string) => (SAMPLE ? "46348559193224090" : c);

const holdersC = cached<Holder[]>(() => 6 * 3600_000);
export const shareholders = (code: string) => holdersC(code, async () => parseShareholders(await get(`${BASE}/api/Shareholder/GetInstrumentShareHolderLast/${code}`, `shareholders-${sampleCode(code)}.json`)));
const infoC = cached<InstrumentInfo>(() => 3600_000);
export const instrumentInfo = (code: string) => infoC(code, async () => parseInstrumentInfo(await get(`${BASE}/api/Instrument/GetInstrumentInfo/${code}`, `instrument-${sampleCode(code)}.json`)));
const capC = cached<ShareChange[]>(() => 24 * 3600_000);
/** Capital increases (share-count changes), newest first. No recorded sample: empty in TSE_SAMPLE mode. */
export const capitalChanges = (code: string) => capC(code, async () => SAMPLE ? [] : parseShareChanges(await get(`${BASE}/api/Instrument/GetInstrumentShareChange/${code}`, "")));
const tradesC = cached<Trade[]>(() => live());
/** Today's trades, newest first (tsetmc publishes these per symbol). */
export const trades = (code: string) => tradesC(code, async () => parseTrades(await get<{ trade?: Record<string, unknown>[] }>(`${BASE}/api/Trade/GetTrade/${code}`, `trades-${sampleCode(code)}.json`).catch((e) => { if (SAMPLE) return { trade: [] }; throw e; })));
const idxC = cached<IndexRow[]>(() => live(), 4);
export const indices = () => idxC("all", async () => parseIndices(await get(`${BASE}/api/Index/GetIndexB1LastAll/All/1`, "indices.json")));
const OVERALL = "32097828799138957";
const idxDayC = cached<{ t: number; v: number }[]>(() => live(), 4);
export const overallIntraday = () => idxDayC(OVERALL, async () => parseIndexIntraday(await get(`${BASE}/api/Index/GetIndexB1LastDay/${OVERALL}`, "index-overall.json")));

type Others = { funds: Fund[]; bonds: Bond[]; listed: ReturnType<typeof parseListed>; at: number };
const fbC = cached<Others>(() => live(), 2);
/** Funds (with NAV and bubble) and bonds (with yield to maturity), from the same market-watch endpoint. */
export const fundsBonds = (): Promise<Others> => fbC("fb", async () => {
  const q = "market=0&industrialGroup=&paperTypes%5B0%5D=3&paperTypes%5B1%5D=4&paperTypes%5B2%5D=5&paperTypes%5B3%5D=7&paperTypes%5B4%5D=8&paperTypes%5B5%5D=9&showTraded=false&withBestLimits=false&hEven=0&RefID=0";
  const j = await get<{ marketwatch: Record<string, unknown>[] }>(`${BASE}/api/ClosingPrice/GetMarketWatch?${q}`, "marketwatch-funds-bonds.json", 25000);
  return { funds: parseFunds(j), bonds: parseBonds(j), listed: parseListed(j), at: Date.now() };
});
/** Everything on the board besides stocks and options: rights issues, funds, bonds, commodity certificates. */
export const boardOthers = async () => (await fundsBonds()).listed;

// ---------- Codal statements ----------
async function codalPage(url: string, sample: string): Promise<Datasource | null> {
  if (SAMPLE) return JSON.parse(await sampleFile(sample).catch(() => "null"));
  const r = await fetch(url, { signal: AbortSignal.timeout(40000), cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (Namagar)" }, redirect: "follow" });
  if (!r.ok) throw new Error(`codal ${r.status}`);
  const len = Number(r.headers.get("content-length") || 0); if (len > 5_000_000) return null;
  return extractDatasource(await r.text());
}
async function lettersOf(symbol: string, code: string, max: number) {
  const out: CodalLetter[] = [];
  for (let p = 1; p <= 3 && out.length < max; p++) {
    const ls = await codal(symbol, p); if (!ls.length) break;
    out.push(...ls.filter((l) => l.code === code && l.hasHtml && !/اصلاحیه/.test(l.title)));
  }
  return out.slice(0, max);
}
/** Prefer the company's own (not consolidated, not a subsidiary's) statements; fall back to the first. */
const pickOwn = (ls: CodalLetter[]) => ls.find((l) => !/تلفیقی|\(شرکت/.test(l.title)) ?? ls[0];
const fsC = cached<(Statements & { url: string }) | null>(() => 6 * 3600_000, 200);
/** Latest published financial statements (ن-۱۰) of a symbol: income, balance sheet, cash flow. */
export const statements = (symbol: string) => fsC(symbol, async () => {
  const l = SAMPLE ? (symbol === "فولاد" ? pickOwn((await codal("فولاد")).filter((x) => x.code === "ن-۱۰")) : undefined) : pickOwn(await lettersOf(symbol, "ن-۱۰", 6));
  if (!l) return null;
  const [bal, inc, cf] = await Promise.all([[0, "balance"], [1, "income"], [9, "cashflow"]].map(([id, n]) => codalPage(`${l.url}&sheetId=${id}`, `codal-fs-${n}.json`).catch(() => null)));
  const d = inc ?? bal ?? cf; if (!d) return null;
  return {
    title: `صورت‌های مالی ${d.period ?? 12} ماهه منتهی به ${d.periodEndToDate ?? ""}${d.isConsolidated ? " (تلفیقی)" : ""}`, period: d.periodEndToDate ?? "", months: d.period ?? 12, audited: !!d.isAudited, url: l.url, published: (d.publishDateTime ?? "").slice(0, 10), consolidated: !!d.isConsolidated,
    income: inc && sheetGrid(inc, /^IncomeStatement$/), balance: bal && sheetGrid(bal, /^BalanceSheet$/), cashflow: cf && sheetGrid(cf, /^CashFlow$/),
  };
});
const maC = cached<{ period: string; sales: number; ytd: number | null; ytdLastYear: number | null; url: string }[]>(() => 6 * 3600_000, 200);
/** Monthly sales from the last monthly-activity reports (ن-۳۰), oldest first. */
export const monthly = (symbol: string, n = 6) => maC(symbol, async () => {
  const ls = SAMPLE ? (symbol === "فولاد" ? (await codal("فولاد")).filter((x) => x.code === "ن-۳۰" && !/اصلاحیه/.test(x.title)).slice(0, 5) : []) : await lettersOf(symbol, "ن-۳۰", n);
  const rows = await Promise.all(ls.map(async (l, i) => { const d = await codalPage(l.url, `codal-monthly-${i}.json`).catch(() => null); const m = d && monthlySales(d); return m ? { ...m, url: l.url } : null; }));
  return rows.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.period.localeCompare(b.period));
});
const idxHistC = cached<{ t: number; c: number }[]>(() => 6 * 3600_000, 2);
/** Daily history of the overall index (for portfolio benchmarks). No recorded sample: empty in TSE_SAMPLE mode. */
export const overallHistory = () => idxHistC(OVERALL, async () => {
  if (SAMPLE) return [];
  const j = await get<{ indexB2?: { dEven: number; xNivInuClMresIbs: number }[] }>(`${BASE}/api/Index/GetIndexB2History/${OVERALL}`, "");
  return (j.indexB2 ?? []).map((x) => { const d = String(x.dEven); return { t: Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 1000, c: Number(x.xNivInuClMresIbs) }; })
    .filter((x) => Number.isFinite(x.t) && x.c > 0).sort((a, b) => a.t - b.t);
});
