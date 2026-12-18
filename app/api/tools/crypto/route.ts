import { NextResponse } from "next/server";
import { providerLast, getQuote } from "@/lib/market/registry";
import { robustMedian } from "@/lib/market/gold";

export const dynamic = "force-dynamic";
// Published taker fees (approx.); shown to the user so the net spread is honest.
const FEES: Record<string, number> = { nobitex: 0.0025, wallex: 0.002, binance: 0.001 };
const NAMES: Record<string, string> = { nobitex: "نوبیتکس", wallex: "والکس", binance: "بایننس" };
const IR = [{ ex: "nobitex", tether: "USDTIRT", coins: { BTC: "BTCIRT", ETH: "ETHIRT" } }, { ex: "wallex", tether: "USDTTMN", coins: { BTC: "BTCTMN", ETH: "ETHTMN" } }] as const;
const last = (p: string, t: string) => providerLast(p, t).catch(() => NaN);

export async function GET() {
  const tethers = await Promise.all(IR.map(async (x) => ({ ex: x.ex, name: NAMES[x.ex], price: await last(x.ex, x.tether) })));
  const usd = await getQuote("USDIRT").catch(() => null);
  const med = robustMedian(tethers.map((t) => t.price));
  const coins = await Promise.all((["BTC", "ETH"] as const).map(async (c) => {
    const global = await last("binance", `${c}USDT`);
    const globalToman = global * med.value;
    const rows = await Promise.all(IR.map(async (x) => {
      const price = await last(x.ex, x.coins[c]);
      const gap = ((price - globalToman) / globalToman) * 100;
      const fees = (FEES[x.ex] + FEES.binance) * 100;
      return { ex: x.ex, name: NAMES[x.ex], price, gapPct: gap, netPct: Math.sign(gap) * Math.max(0, Math.abs(gap) - fees), feesPct: fees };
    }));
    return { coin: c, globalUsdt: global, globalToman, rows };
  }));
  return NextResponse.json({
    tether: { sources: tethers, median: med.value, dropped: med.dropped, freeUsd: usd?.last ?? null, gapVsFreeUsdPct: usd ? ((med.value - usd.last) / usd.last) * 100 : null },
    coins, fees: FEES, asOf: Math.floor(Date.now() / 1000),
    note: "اختلاف خالص = اختلاف قیمت منهای کارمزد معامله در دو طرف؛ هزینه‌ی انتقال و برداشت لحاظ نشده است.",
  });
}
