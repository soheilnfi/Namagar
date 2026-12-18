import { NextRequest, NextResponse } from "next/server";
import { getSeries, getQuote } from "@/lib/market/registry";
import { GOLD_ITEMS, intrinsic, bubblePct, hiddenDollar, bubbleSeries } from "@/lib/market/gold";

export const dynamic = "force-dynamic";
const safe = <T,>(p: Promise<T>) => p.catch(() => null);

export async function GET(req: NextRequest) {
  const histSym = req.nextUrl.searchParams.get("history");
  if (histSym) {
    const item = GOLD_ITEMS.find((i) => i.symbol === histSym.toUpperCase());
    if (!item) return NextResponse.json({ error: "unknown" }, { status: 400 });
    const [p, o, u] = await Promise.all([getSeries(item.symbol, "1D", 1000), getSeries("XAUUSD", "1D", 1000), getSeries("USDIRT", "1D", 1000)]);
    return NextResponse.json({ symbol: item.symbol, series: bubbleSeries(p.candles, o.candles, u.candles, item.pure) });
  }
  const [ounce, usd, silver, btc] = await Promise.all([safe(getQuote("XAUUSD")), safe(getQuote("USDIRT")), safe(getQuote("XAGUSD")), safe(getQuote("BTCUSDT"))]);
  if (!ounce || !usd) return NextResponse.json({ error: "ounce or dollar unavailable" }, { status: 502 });
  const items = await Promise.all(GOLD_ITEMS.map(async (i) => {
    const q = await safe(getQuote(i.symbol)); if (!q) return { ...i, error: true };
    const value = intrinsic(i.pure, ounce.last, usd.last);
    return { symbol: i.symbol, nameFa: i.nameFa, price: q.last, changePct: q.changePct, value, bubblePct: bubblePct(q.last, value), bubbleToman: q.last - value, hiddenDollar: hiddenDollar(q.last, i.pure, ounce.last), asOf: q.asOf, source: q.source };
  }));
  const coin = items.find((x) => x.symbol === "SEKKEH" && "price" in x) as { price: number } | undefined;
  return NextResponse.json({
    ounce: { last: ounce.last, source: ounce.source }, usd: { last: usd.last, source: usd.source },
    items,
    ratios: [
      silver && { id: "gold-silver", fa: "طلا به نقره", value: ounce.last / silver.last },
      btc && { id: "btc-gold", fa: "بیت‌کوین به انس طلا", value: btc.last / ounce.last },
      coin && { id: "coin-usd", fa: "سکه امامی به دلار", value: coin.price / usd.last },
    ].filter(Boolean),
    asOf: Math.floor(Date.now() / 1000),
  });
}
