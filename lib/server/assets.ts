// The main assets an Iranian investor compares (dollar, gold, coin, crypto, the stock index), as daily closes.
// Used by the intermarket and rotation pages.
import { getSeries } from "../market/registry";
import { findInstrument } from "../market/instruments";
import { syncInstruments } from "../market/instrumentsServer";
import { overallHistory } from "../tse/server";
import { byDay, inToman, type DayClose } from "../market/intermarket";

const LIST: [string, string][] = [["USDIRT", "دلار آزاد"], ["EURIRT", "یورو"], ["GERAM18", "طلای ۱۸ عیار"], ["SEKKEH", "سکه امامی"], ["SILVER999", "نقره"],
  ["XAUUSD", "انس طلا"], ["XAGUSD", "انس نقره"], ["BTCUSDT", "بیت‌کوین"], ["ETHUSDT", "اتریوم"]];
/** The overall index is not a tradable instrument here, so it has no chart page of its own. */
export const INDEX_KEY = "TEDPIX";
export type Asset = { symbol: string; fa: string; /** priced in dollars at the source */ usd: boolean; link: string | null; days: DayClose };
export type Unit = "irt" | "own";

let hit: { at: number; v: { assets: Asset[]; failed: string[] } } | null = null;
/** Every asset we could get a daily history for; `failed` names the ones a source did not answer for. */
async function raw(): Promise<{ assets: Asset[]; failed: string[] }> {
  if (hit && Date.now() - hit.at < 120_000) return hit.v;
  await syncInstruments();
  const failed: string[] = [];
  const got = await Promise.all(LIST.map(async ([symbol, fa]): Promise<Asset | null> => {
    const inst = findInstrument(symbol); if (!inst) return null; // switched off in the admin panel
    try { const s = await getSeries(symbol, "1D", 400); const days = byDay(s.candles); if (days.size < 2) throw new Error("empty"); return { symbol, fa, usd: inst.quote === "USD" || inst.quote === "USDT", link: `/chart/${symbol}`, days }; }
    catch { failed.push(fa); return null; }
  }));
  const idx = await overallHistory().catch(() => []);
  const assets = got.filter((x): x is Asset => !!x);
  if (idx.length > 1) assets.push({ symbol: INDEX_KEY, fa: "شاخص کل بورس", usd: false, link: null, days: byDay(idx.slice(-400)) });
  const v = { assets, failed }; if (assets.length) hit = { at: Date.now(), v }; return v;
}
/** unit "irt": dollar-priced assets are multiplied by the free dollar of each day, so every line is what a toman holder
 *  saw. Falls back to each asset's own currency when the dollar itself is unavailable (`unit` in the result says which). */
export async function mainAssets(unit: Unit): Promise<{ assets: Asset[]; failed: string[]; unit: Unit }> {
  const { assets, failed } = await raw(); const usd = assets.find((a) => a.symbol === "USDIRT");
  if (unit === "own" || !usd) return { assets, failed, unit: "own" };
  return { assets: assets.map((a) => (a.usd ? { ...a, days: inToman(a.days, usd.days) } : a)), failed, unit: "irt" };
}
