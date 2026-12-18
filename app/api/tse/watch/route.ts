import { NextRequest, NextResponse } from "next/server";
import { watch, breadth, sectors } from "@/lib/tse/server";
import { guardBulk } from "@/lib/tse/guard";
import { bad } from "@/lib/server/http";
export const dynamic = "force-dynamic";

// Stocks only; options go through /api/tse/options. Order book is trimmed to the first level here.
export async function GET(req: NextRequest) {
  const g = await guardBulk(req); if (g) return g;
  try {
    const s = await watch();
    const st = s.rows.filter((r) => r.kind === "stock");
    const rows = st.map((r) => ({
      c: r.insCode, s: r.symbol, n: r.name, sec: r.sector, secN: r.sectorName, mk: r.market,
      last: r.last, close: r.close, lp: r.lastPct, cp: r.closePct, vol: r.volume, val: r.value, tr: r.trades, cap: r.marketCap, pe: r.pe,
      bp: r.buyerPower, net: r.netIndividual, ib: r.individualBuyShare,
      q: r.levels[0]?.ask === 0 && r.maxAllowed && r.levels[0]?.bid >= r.maxAllowed ? 1 : r.levels[0]?.bid === 0 && r.minAllowed && r.levels[0]?.ask <= r.minAllowed ? -1 : 0,
    }));
    return NextResponse.json({ at: s.at, breadth: breadth(s.rows), sectors: sectors(s.rows), rows }, { headers: { "Cache-Control": "private, max-age=15" } });
  } catch (e) { return bad(`دیده‌بان در دسترس نیست (${(e as Error).message})`, 502); }
}
