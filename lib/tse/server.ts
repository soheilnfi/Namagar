import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseMarketWatch, parseClientTypeAll, parseClientHistory, parseCodal, parseOptionName, flow, type Stock, type ClientType, type ClientDay, type CodalLetter } from "./parse";
import { jalaliToGregorian } from "./jalali";

// tsetmc and Codal answer only from Iranian IPs. In development on a non-Iranian
// network set TSE_SAMPLE=1 to serve the recorded responses in data/tse-sample.
const SAMPLE = process.env.TSE_SAMPLE === "1" && process.env.NODE_ENV !== "production";
const BASE = process.env.TSETMC_API || "https://cdn.tsetmc.com";
const CODAL = process.env.CODAL_API || "https://search.codal.ir";
const UA = { "User-Agent": "Mozilla/5.0 (Namagar)" };

async function get<T>(url: string, sample: string, timeout = 15000): Promise<T> {
  if (SAMPLE) return JSON.parse(await readFile(path.join(process.cwd(), "data/tse-sample", sample), "utf8"));
  const r = await fetch(url, { signal: AbortSignal.timeout(timeout), cache: "no-store", headers: UA });
  if (!r.ok) throw new Error(`upstream ${r.status}`);
  return r.json() as Promise<T>;
}

/** Trading session 09:00–12:30 Tehran, Saturday–Wednesday. */
export function marketOpen(d = new Date()) {
  const t = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Tehran" }));
  const m = t.getHours() * 60 + t.getMinutes();
  return t.getDay() !== 4 && t.getDay() !== 5 && m >= 8 * 60 + 45 && m <= 12 * 60 + 40;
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

export function breadth(rows: Row[]) {
  const st = rows.filter((r) => r.kind === "stock" && r.trades > 0);
  const tot = (f: (r: Row) => number) => st.reduce((a, r) => a + f(r), 0);
  return {
    count: st.length, up: st.filter((r) => r.closePct > 0).length, down: st.filter((r) => r.closePct < 0).length,
    buyQueue: st.filter((r) => r.levels[0]?.ask === 0 && r.levels[0]?.bid >= r.maxAllowed && r.maxAllowed > 0).length,
    sellQueue: st.filter((r) => r.levels[0]?.bid === 0 && r.levels[0]?.ask <= r.minAllowed && r.minAllowed > 0).length,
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
