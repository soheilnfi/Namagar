// Main assets side by side: how their returns moved together, and what each did over the period (first day = 100).
import { NextRequest, NextResponse } from "next/server";
import { mainAssets } from "@/lib/server/assets";
import { corrMatrix, indexed, lastDay, pairCorrelation } from "@/lib/market/intermarket";
import { bad, ip, limited } from "@/lib/server/http";

export const dynamic = "force-dynamic";
const PERIODS = [30, 90, 180, 365];

export async function GET(req: NextRequest) {
  if (limited(`intermarket:${ip(req)}`, 40, 60_000)) return bad("درخواست زیاد است؛ یک دقیقه صبر کنید", 429);
  const q = req.nextUrl.searchParams; const days = Number(q.get("days") ?? 90); if (!PERIODS.includes(days)) return bad("بازه‌ی نامعتبر");
  try {
    const { assets, failed, unit } = await mainAssets(q.get("unit") === "own" ? "own" : "irt");
    if (assets.length < 2) return bad("قیمت دارایی‌ها در دسترس نیست", 502);
    // the window ends on the newest day any asset has; Iranian markets may be a day or two behind crypto
    const to = Math.max(...assets.map((a) => lastDay(a.days))), from = to - days;
    // Iranian markets trade about five days in seven: ask for roughly half of the calendar days as shared returns
    const min = Math.max(10, Math.floor(days * 0.4)); const series = assets.map((a) => a.days);
    const matrix = corrMatrix(series, from, min);
    const shared = assets.map((_, i) => assets.map((__, j) => (i === j ? null : pairCorrelation(series[i], series[j], from, 0).n)));
    const perf = assets.map((a) => { const pts = indexed(a.days, from); return { key: a.symbol, fa: a.fa, pts, chgPct: pts.length ? pts[pts.length - 1].v - 100 : null }; });
    return NextResponse.json({ days, unit, failed, min, from: from * 86400, to: to * 86400, assets: assets.map((a) => ({ key: a.symbol, fa: a.fa, link: a.link, usd: a.usd })), matrix, shared, perf });
  } catch (e) { console.error("intermarket", (e as Error).message); return bad("داده در دسترس نیست", 502); }
}
