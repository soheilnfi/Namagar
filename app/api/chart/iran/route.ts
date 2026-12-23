import { exchangeWhy } from "@/lib/market/errors";
import { NextRequest, NextResponse } from "next/server";
import { tseCode } from "@/lib/market/instruments";
import { clientHistory } from "@/lib/tse/server";

// Iran-specific chart series for TSE symbols, from the daily individual/institutional (حقیقی/حقوقی) history:
// buyer power = per-capita individual buy ÷ per-capita individual sell; flow = individual net money (billion toman).
export async function GET(req: NextRequest) {
  const code = tseCode((req.nextUrl.searchParams.get("symbol") || "").toUpperCase());
  if (!code) return NextResponse.json({ error: "فقط برای نمادهای بورس تهران" }, { status: 400 });
  try {
    const h = await clientHistory(code);
    const rows = h.map((d) => {
      const s = String(d.date).replace(/\D/g, ""); const t = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 1000;
      const pb = d.buyICount ? d.buyIValue / d.buyICount : 0, ps = d.sellICount ? d.sellIValue / d.sellICount : 0;
      return { t, power: ps ? pb / ps : NaN, flow: (d.buyIValue - d.sellIValue) / 1e9 }; // toman → billion toman
    }).filter((r) => r.t > 0).sort((a, b) => a.t - b.t);
    let cum = 0; const cumFlow = rows.map((r) => (cum += r.flow));
    return NextResponse.json({
      iran_power: { t: rows.map((r) => r.t), lines: [{ key: "قدرت خریدار حقیقی", values: rows.map((r) => r.power), color: "#26a69a" }], levels: [1] },
      iran_flow: { t: rows.map((r) => r.t), lines: [{ key: "ورود پول حقیقی (میلیارد تومان)", values: rows.map((r) => r.flow), hist: true }, { key: "تجمعی", values: cumFlow, color: "#ff9800" }], levels: [0] },
    }, { headers: { "Cache-Control": "public, max-age=600" } });
  } catch (e) { return NextResponse.json({ error: exchangeWhy(e) }, { status: 502 }); }
}
