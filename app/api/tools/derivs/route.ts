// Crypto derivatives: one row per coin (open interest, funding, long/short, liquidations), or the history of one coin.
import { NextRequest, NextResponse } from "next/server";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { binanceTicker, derivSymbols, fundingHistory, fundingYearly, hasFutures, lsRatio, oiHistory, openInterest, PERIODS, PERIOD_SEC, premium, takerRatio, topRatio, type Period } from "@/lib/market/derivatives";
import { liq24h, liqSeries, oiArchiveDaily } from "@/lib/server/derivs";
import { bad, ip, limited } from "@/lib/server/http";
import { analysisLimits, getSetting } from "@/lib/server/settings";

export const dynamic = "force-dynamic";
const last = <T,>(a: T[]) => a[a.length - 1];

export async function GET(req: NextRequest) {
  if (limited(`derivs:${ip(req)}`, 60, 60_000)) return bad("درخواست زیاد است؛ یک دقیقه صبر کنید", 429);
  await syncInstruments();
  const symbol = req.nextUrl.searchParams.get("symbol");
  if (symbol) {
    const tk = binanceTicker(symbol); if (!tk || !hasFutures(tk)) return bad("این نماد بازار آتی ندارد", 404);
    const pq = req.nextUrl.searchParams.get("period") as Period; const period: Period = PERIODS.includes(pq) ? pq : "1h"; const step = PERIOD_SEC[period];
    try {
      const [oi, ls, top, taker, funding, liq, arch] = await Promise.all([oiHistory(tk, period), lsRatio(tk, period).catch(() => []), topRatio(tk, period).catch(() => []), takerRatio(tk, period).catch(() => []),
        fundingHistory(tk, 200).catch(() => []), liqSeries(tk, step, Math.floor(Date.now() / 1000) - step * 300), period === "1d" ? oiArchiveDaily(tk) : []]);
      // days the exchange no longer serves come from our own archive
      const first = oi[0]?.t ?? Infinity; const older = arch.filter((a) => a.t < first);
      return NextResponse.json({ symbol: symbol.toUpperCase(), period, oi: [...older, ...oi], ls, top, taker, funding, liq });
    } catch (e) { return bad(/400/.test((e as Error).message) ? "این نماد بازار آتی ندارد" : "آمار بازار آتی در دسترس نیست", 502); }
  }
  const liq = await liq24h();
  const rows = (await Promise.all(derivSymbols(analysisLimits(await getSetting("analysis")).derivSymbols).map(async (i) => {
    const tk = i.sources[0].ticker;
    try {
      const [p, oiNow, hist, ls, top, taker] = await Promise.all([premium(tk), openInterest(tk), oiHistory(tk, "1h", 25).catch(() => []), lsRatio(tk, "1h", 1).catch(() => []), topRatio(tk, "1h", 1).catch(() => []), takerRatio(tk, "1h", 1).catch(() => [])]);
      const old = hist[0]?.oi; const l = liq.by.get(tk);
      return { symbol: i.symbol, nameFa: i.nameFa, mark: p.mark, basisPct: p.basisPct, fundingPct: p.fundingPct, fundingYearlyPct: fundingYearly(p.fundingPct), nextFunding: p.nextFunding,
        oiUsd: oiNow * p.mark, oiChgPct: old ? ((oiNow - old) / old) * 100 : null, lsRatio: last(ls)?.ratio ?? null, longPct: last(ls)?.long ?? null, topRatio: last(top)?.ratio ?? null, takerRatio: last(taker)?.ratio ?? null,
        liqLong: l?.long ?? 0, liqShort: l?.short ?? 0, liqMax: l?.max ?? 0 };
    } catch { return null; }
  }))).filter((x): x is NonNullable<typeof x> => !!x);
  if (!rows.length) return bad("آمار بازار آتی در دسترس نیست", 502);
  return NextResponse.json({ rows, liqSince: liq.since, asOf: Math.floor(Date.now() / 1000) });
}
