// Crypto-specific chart series, aligned to the chart's own bars: the aggressive buy/sell split of every bar (delta, CVD)
// for symbols priced on Binance, and futures statistics (open interest, funding, long/short, taker ratio, liquidations)
// for coins that have a futures market.
import { NextRequest, NextResponse } from "next/server";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { TIMEFRAMES, TF_SECONDS, type Timeframe } from "@/lib/market/types";
import { binanceTicker, cvd, flowOf, fundingHistory, hasFutures, lsRatio, oiHistory, periodOf, takerRatio, topRatio } from "@/lib/market/derivatives";
import { liqSeries } from "@/lib/server/derivs";
import { bad, ip, limited } from "@/lib/server/http";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  if (limited(`chartc:${ip(req)}`, 90, 60_000)) return bad("درخواست زیاد است", 429);
  await syncInstruments();
  const q = req.nextUrl.searchParams; const tk = binanceTicker(q.get("symbol") || ""); const tf = q.get("tf") as Timeframe;
  if (!tk || !TIMEFRAMES.includes(tf)) return bad("فقط برای رمزارزهای دارای قیمت جهانی");
  const want = new Set((q.get("kinds") || "").split(",")); const out: Record<string, unknown> = {};
  const need = (...k: string[]) => k.some((x) => want.has(x));
  const jobs: Promise<void>[] = [];
  if (need("flow_delta", "flow_cvd")) jobs.push(flowOf(tk, tf, 1000).then((bars) => {
    const { delta, cum } = cvd(bars); const t = bars.map((b) => b.t);
    out.flow_delta = { t, lines: [{ key: "دلتای حجم (خرید − فروش تهاجمی)", values: delta, hist: true }], levels: [0] };
    out.flow_cvd = { t, lines: [{ key: "دلتای تجمعی حجم (CVD)", values: cum, color: "#2962ff" }] };
  }));
  if (hasFutures(tk)) {
    const p = periodOf(tf);
    if (need("deriv_oi")) jobs.push(oiHistory(tk, p, 500).then((r) => { out.deriv_oi = { t: r.map((x) => x.t), step: true, lines: [{ key: "موقعیت‌های باز (میلیون دلار)", values: r.map((x) => x.usd / 1e6), color: "#ff9800" }] }; }));
    if (need("deriv_funding")) jobs.push(fundingHistory(tk, 500).then((r) => { out.deriv_funding = { t: r.map((x) => x.t), step: true, lines: [{ key: "نرخ فاندینگ (٪)", values: r.map((x) => x.pct), color: "#00bcd4" }], levels: [0] }; }));
    if (need("deriv_ls")) jobs.push(Promise.all([lsRatio(tk, p, 500), topRatio(tk, p, 500).catch(() => [])]).then(([a, b]) => {
      const bt = new Map(b.map((x) => [x.t, x.ratio]));
      out.deriv_ls = { t: a.map((x) => x.t), step: true, lines: [{ key: "نسبت لانگ به شورت (همه‌ی حساب‌ها)", values: a.map((x) => x.ratio), color: "#26a69a" }, { key: "حساب‌های بزرگ", values: a.map((x) => bt.get(x.t) ?? NaN), color: "#e91e63" }], levels: [1] };
    }));
    if (need("deriv_taker")) jobs.push(takerRatio(tk, p, 500).then((r) => { out.deriv_taker = { t: r.map((x) => x.t), step: true, lines: [{ key: "نسبت خرید به فروش تهاجمی (آتی)", values: r.map((x) => x.ratio), color: "#9c27b0" }], levels: [1] }; }));
    // weekly and monthly bars do not start on bucket boundaries: liquidations are shown up to daily bars
    if (need("deriv_liq") && TF_SECONDS[tf] <= 86400) jobs.push(liqSeries(tk, TF_SECONDS[tf], Math.floor(Date.now() / 1000) - TF_SECONDS[tf] * 1000).then((r) => {
      out.deriv_liq = { t: r.map((x) => x.t), lines: [{ key: "لیکوییدیشن شورت (هزار دلار)", values: r.map((x) => x.short / 1e3), hist: true }, { key: "لیکوییدیشن لانگ", values: r.map((x) => -x.long / 1e3), hist: true }], levels: [0] };
    }));
  }
  await Promise.all(jobs.map((j) => j.catch(() => {})));
  return NextResponse.json(out, { headers: { "Cache-Control": "private, max-age=20" } });
}
