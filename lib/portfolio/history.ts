// Value history, time- and money-weighted returns, benchmarks and risk for one portfolio (spec §11).
// Runs on the server from the owner's decrypted transactions; nothing here is stored.
import { getSeries } from "../market/registry";
import { findInstrument } from "../market/instruments";
import { overallHistory } from "../tse/server";
import { getSetting } from "../server/settings";
import { isManual, twrCurve, xirr, mwrFlows, dailyReturns, maxDrawdown, volatility, beta, var95, correlation, concentration, monthly, type Tx, type Point } from "./calc";
import type { Candle } from "../market/types";

const DAY = 86400; const dayOf = (t: number) => Math.floor(t / DAY) * DAY;
type Closes = Map<number, number>;
async function closes(symbol: string): Promise<Closes> {
  const s = await getSeries(symbol, "1D", 1500).catch(() => null);
  return new Map((s?.candles ?? []).map((c: Candle) => [dayOf(c.t), c.c]));
}
/** Last known close on or before day d (carry forward over weekends and holidays). */
function at(m: Closes, sorted: number[], d: number) { let lo = 0, hi = sorted.length - 1, k = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (sorted[mid] <= d) { k = mid; lo = mid + 1; } else hi = mid - 1; } return k < 0 ? undefined : m.get(sorted[k]); }

export async function analytics(txs: Tx[]) {
  if (!txs.length) return null;
  const now = Math.floor(Date.now() / 1000); const start = dayOf(Math.min(...txs.map((t) => t.at)));
  const syms = [...new Set(txs.map((t) => t.symbol))].filter((s) => !isManual(s));
  const series = new Map(await Promise.all([...syms, "USDIRT"].map(async (s) => [s, await closes(s)] as const)));
  const sortedKeys = new Map([...series.entries()].map(([k, m]) => [k, [...m.keys()].sort((a, b) => a - b)]));
  const px = (s: string, d: number) => at(series.get(s)!, sortedKeys.get(s)!, d);
  const usdIrt = (d: number) => px("USDIRT", d);
  const fxOf = (s: string, d: number) => (isManual(s) || findInstrument(s)?.quote === "IRT" ? 1 : usdIrt(d) ?? NaN);
  const sorted = [...txs].sort((a, b) => a.at - b.at);
  const days: number[] = []; for (let d = start; d <= dayOf(now); d += DAY) days.push(d);
  if (days.length > 2000) days.splice(0, days.length - 2000);
  const qty = new Map<string, number>(); const manual = new Map<string, number>(); let k = 0;
  const pts: Point[] = [];
  for (const d of days) {
    let flow = 0;
    while (k < sorted.length && dayOf(sorted[k].at) <= d) {
      const t = sorted[k++]; const fx = fxOf(t.symbol, d); const amt = t.qty * t.price * fx; const costs = (t.fee + (t.tax ?? 0)) * fx;
      if (t.side === "buy") { qty.set(t.symbol, (qty.get(t.symbol) ?? 0) + t.qty); flow += amt + costs; }
      else if (t.side === "sell") { qty.set(t.symbol, Math.max(0, (qty.get(t.symbol) ?? 0) - t.qty)); flow -= amt - costs; }
      else if (t.side === "bonus") qty.set(t.symbol, (qty.get(t.symbol) ?? 0) + t.qty);
      else if (t.side === "dividend" && t.paid !== false) flow -= amt - costs;
      if (isManual(t.symbol) && t.side !== "dividend") manual.set(t.symbol, t.price);
    }
    let value = 0;
    for (const [s, q] of qty) { if (!q) continue; const p = isManual(s) ? manual.get(s) : px(s, d); const fx = fxOf(s, d); if (p != null && Number.isFinite(fx)) value += q * p * fx; }
    pts.push({ t: d, value, flow });
  }
  const twr = twrCurve(pts);
  const last = pts[pts.length - 1];
  const mwr = xirr(mwrFlows(txs, (t) => fxOf(t.symbol, dayOf(t.at)), now, last.value));
  // benchmarks, rebased to the first day
  const bm: { key: string; fa: string; curve: { t: number; r: number }[] }[] = [];
  const rebased = async (key: string, fa: string, get: (d: number) => number | undefined) => { const b0 = get(days[0]); if (!b0) return; bm.push({ key, fa, curve: days.map((d) => ({ t: d, r: ((get(d) ?? b0) / b0 - 1) * 100 })) }); };
  for (const [s, fa] of [["USDIRT", "دلار آزاد"], ["GERAM18", "طلای ۱۸ عیار"], ["BTCIRT", "بیت‌کوین"]] as const) {
    if (!series.has(s)) { series.set(s, await closes(s)); sortedKeys.set(s, [...series.get(s)!.keys()].sort((a, b) => a - b)); }
    await rebased(s, fa, (d) => px(s, d));
  }
  const idx = await overallHistory().catch(() => []);
  if (idx.length) { const m = new Map(idx.map((x) => [dayOf(x.t), x.c])); const ks = [...m.keys()]; await rebased("TSE", "شاخص کل بورس", (d) => at(m, ks, d)); }
  const b = await getSetting("benchmarks");
  for (const [key, fa, pct] of [["INF", "تورم (تخمینی)", b.inflationPct], ["FIX", "صندوق درآمد ثابت (تخمینی)", b.fixedIncomePct]] as const)
    bm.push({ key, fa, curve: days.map((d) => ({ t: d, r: (Math.pow(1 + pct / 100, (d - days[0]) / (365 * DAY)) - 1) * 100 })) });
  // risk on the time-weighted index (flows removed)
  const index = twr.map((p) => 1 + p.r / 100); const r = dailyReturns(index).slice(-365);
  const mkt = bm.find((x) => x.key === "TSE") ?? bm.find((x) => x.key === "USDIRT");
  const mr = mkt ? dailyReturns(mkt.curve.map((p) => 1 + p.r / 100)).slice(-365) : [];
  const held = [...qty.entries()].filter(([s, q]) => q > 0 && !isManual(s)).map(([s]) => s);
  const rets = new Map(held.map((s) => { const ks = sortedKeys.get(s)!; const last120 = ks.slice(-121).map((d) => series.get(s)!.get(d)! * fxOf(s, d)); return [s, dailyReturns(last120)]; }));
  const corr = held.slice(0, 12).map((a) => ({ symbol: a, row: held.slice(0, 12).map((b2) => (a === b2 ? 1 : correlation(rets.get(a)!, rets.get(b2)!))) }));
  const weights = [...qty.entries()].filter(([, q]) => q > 0).map(([s, q]) => { const p = isManual(s) ? manual.get(s) : px(s, dayOf(now)); return p != null ? (q * p * fxOf(s, dayOf(now)) / (last.value || 1)) * 100 : 0; });
  const step = Math.max(1, Math.floor(pts.length / 400)); // keep at most ~400 points for the chart
  const thin = <T,>(xs: T[]) => xs.filter((_, i) => i % step === 0 || i === xs.length - 1);
  return {
    curve: thin(pts.map((p, i) => ({ t: p.t, value: p.value, twr: twr[i].r }))), benchmarks: bm.map((x) => ({ ...x, curve: thin(x.curve) })),
    twr: twr[twr.length - 1]?.r ?? 0, mwr, days: days.length, monthly: monthly(twr),
    risk: { maxDrawdown: maxDrawdown(index), volatility: volatility(r), var95: var95(r), beta: mkt ? beta(r, mr) : null, betaVs: mkt?.fa ?? null, ...concentration(weights), corr },
  };
}
