import { exchangeWhy } from "@/lib/market/errors";
import { NextRequest, NextResponse } from "next/server";
import { options, watch } from "@/lib/tse/server";
import { guardBulk } from "@/lib/tse/guard";
import { bad } from "@/lib/server/http";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const g = await guardBulk(req); if (g) return g;
  try {
    const [{ rows, at }, s] = await Promise.all([options(), watch()]);
    const under = req.nextUrl.searchParams.get("u");
    const sel = under ? rows.filter((r) => r.underlying === under) : rows;
    const unders = [...new Set(rows.map((r) => r.underlying))].map((u) => {
      const st = s.bySymbol.get(u); const own = rows.filter((r) => r.underlying === u);
      return { u, price: st?.close || st?.last || null, code: st?.insCode ?? null, value: own.reduce((a, r) => a + r.value, 0), n: own.length };
    }).sort((a, b) => b.value - a.value);
    const spot = under ? s.bySymbol.get(under) : null;
    return NextResponse.json({
      at, unders, spot: spot ? { price: spot.close || spot.last, last: spot.last, code: spot.insCode } : null,
      rows: under ? sel.map((r) => ({ c: r.insCode, s: r.symbol, type: r.type, k: r.strike, exp: r.expiry, days: r.days, last: r.last, close: r.close, yest: r.yesterday, vol: r.volume, val: r.value, bid: r.levels[0]?.bid ?? 0, ask: r.levels[0]?.ask ?? 0, bidQ: r.levels[0]?.bidQty ?? 0, askQ: r.levels[0]?.askQty ?? 0 })) : [],
    });
  } catch (e) { return bad(`بازار آپشن در دسترس نیست (${exchangeWhy(e)})`, 502); }
}
