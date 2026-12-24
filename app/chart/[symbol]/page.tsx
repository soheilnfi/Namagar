import { syncInstruments } from "@/lib/market/instrumentsServer";
import { notFound } from "next/navigation";
import { findInstrument, INSTRUMENTS } from "@/lib/market/instruments";
import { currentUser } from "@/lib/server/auth";
import { parseFormula, symbolsOf } from "@/lib/chart/formula";
import type { Instrument } from "@/lib/market/types";
import Workspace from "@/components/Workspace";
import Rail from "@/components/shell/Rail";
import { getSetting } from "@/lib/server/settings";
import { resolvedNav } from "@/components/shell/AppShell";
import { metaFor } from "@/lib/server/pageMeta";

/** Plain symbols, or a formula such as =BTCUSDT/ETHUSDT (every symbol in it must exist). */
function resolve(raw: string): Instrument | undefined {
  const s = decodeURIComponent(raw);
  if (!s.startsWith("=")) return findInstrument(s);
  try {
    const syms = [...symbolsOf(parseFormula(s))]; const parts = syms.map(findInstrument);
    if (!syms.length || syms.length > 4 || parts.some((p) => !p)) return undefined;
    const tfs = parts.map((p) => p!.timeframes).filter(Boolean) as NonNullable<Instrument["timeframes"]>[];
    return { symbol: s.toUpperCase().replace(/\s+/g, ""), nameFa: "نماد ترکیبی", market: parts[0]!.market, quote: parts[0]!.quote, decimals: 4, tradingHours: "24x7", timeframes: tfs.length ? tfs[0] : undefined, sources: [] };
  } catch { return undefined; }
}
export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }) {
  await syncInstruments();
  const i = resolve((await params).symbol); if (!i) return { title: "نماگر" };
  const label = i.symbol.startsWith("TSE_") ? i.nameFa : `${i.symbol} — ${i.nameFa}`; const title = `چارت ${label} | نماگر`;
  if (i.symbol.startsWith("=")) return { title, robots: { index: false } }; // formulas are anyone's own combination: endless near-duplicates
  return metaFor(`/chart/${encodeURIComponent(i.symbol)}`, title, `چارت زنده‌ی ${label} با اندیکاتور، ابزار رسم، مقایسه‌ی نمادها و تایم‌فریم‌های مختلف در نماگر.`, `/og/symbol-${encodeURIComponent(i.symbol)}.png`);
}
export default async function ChartPage({ params }: { params: Promise<{ symbol: string }> }) {
  await syncInstruments();
  const inst = resolve((await params).symbol);
  if (!inst) notFound();
  const [user, nav, site] = await Promise.all([currentUser(), resolvedNav(), getSetting("site")]);
  // the screen is all chart, so the page's heading is for screen readers and search engines
  return <div className="chart-page"><h1 className="sr-only">چارت {inst.symbol.startsWith("TSE_") ? inst.nameFa : `${inst.symbol} — ${inst.nameFa}`}</h1><Workspace instrument={inst} instruments={INSTRUMENTS} user={user ? { displayName: user.displayName } : null} disclaimer={site.disclaimer} /><Rail nav={nav} user={!!user} onChart /></div>;
}
