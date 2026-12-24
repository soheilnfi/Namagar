// Crypto market map: the most traded coins of the global spot market, sized by the dollar value traded in 24 hours.
import { NextRequest, NextResponse } from "next/server";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { mapStats, pickCoins, tickers24 } from "@/lib/market/cryptoMap";
import { bad, ip, limited } from "@/lib/server/http";
import { analysisLimits, getSetting } from "@/lib/server/settings";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  if (limited(`cmap:${ip(req)}`, 60, 60_000)) return bad("درخواست زیاد است؛ یک دقیقه صبر کنید", 429);
  await syncInstruments();
  try {
    const coins = pickCoins(await tickers24(), analysisLimits(await getSetting("analysis")).mapCoins);
    if (!coins.length) return bad("آمار بازار جهانی در دسترس نیست", 502);
    // a coin we chart ourselves links to its chart, under its Persian name
    const ours = new Map(INSTRUMENTS.filter((i) => i.market === "crypto" && i.sources[0]?.provider === "binance").map((i) => [i.sources[0].ticker, i]));
    return NextResponse.json({ coins: coins.map((c) => { const i = ours.get(c.ticker); return { ...c, symbol: i?.symbol ?? null, nameFa: i ? i.nameFa.split(" / ")[0] : null }; }), stats: mapStats(coins), asOf: Math.floor(Date.now() / 1000) });
  } catch { return bad("آمار بازار جهانی در دسترس نیست", 502); }
}
