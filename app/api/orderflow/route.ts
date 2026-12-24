// Order flow of a symbol priced on Binance: kind=footprint (volume bought and sold at each price of the last bars),
// kind=book (depth curve, walls, and the order-book heat map columns newer than `since`).
import { NextRequest, NextResponse } from "next/server";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";
import { binanceTicker } from "@/lib/market/derivatives";
import { depthCurve, footprintOf, walls } from "@/lib/market/orderflow";
import { watchBook } from "@/lib/server/bookHub";
import { bad, ip, limited } from "@/lib/server/http";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  if (limited(`oflow:${ip(req)}`, 120, 60_000)) return bad("درخواست زیاد است؛ یک دقیقه صبر کنید", 429);
  await syncInstruments();
  const q = req.nextUrl.searchParams; const tk = binanceTicker(q.get("symbol") || "");
  if (!tk) return bad("جریان سفارش فقط برای رمزارزهایی است که قیمت جهانی دارند");
  try {
    if (q.get("kind") === "book") {
      const w = await watchBook(tk); if (!w.book) return bad("دفتر سفارش در دسترس نیست", 502);
      const pct = Math.max(0.2, Math.min(5, Number(q.get("pct")) || 2)); const since = Number(q.get("since")) || 0;
      const d = depthCurve(w.book, pct, 60); if (!d) return bad("دفتر سفارش خالی است", 502);
      return NextResponse.json({ at: Math.floor(w.at / 1000), stale: !!w.error, ...d, walls: walls({ bids: w.book.bids.filter(([x]) => x >= d.mid * (1 - d.pct / 100)), asks: w.book.asks.filter(([x]) => x <= d.mid * (1 + d.pct / 100)) }, w.step * 5), step: w.step, heat: w.cols.filter((c) => c.t > since) });
    }
    const tf = q.get("tf") as Timeframe; if (!TIMEFRAMES.includes(tf)) return bad("تایم‌فریم نامعتبر");
    return NextResponse.json({ tf, ...(await footprintOf(tk, tf)) }, { headers: { "Cache-Control": "private, max-age=5" } });
  } catch (e) { return (e as Error).message === "busy" ? bad("دفتر سفارش نمادهای زیادی هم‌زمان باز شده است؛ یک دقیقه‌ی دیگر دوباره امتحان کنید", 429) : bad("داده‌ی جریان سفارش در دسترس نیست", 502); }
}
