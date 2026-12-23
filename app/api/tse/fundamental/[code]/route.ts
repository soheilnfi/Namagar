import { exchangeWhy } from "@/lib/market/errors";
import { NextRequest, NextResponse } from "next/server";
import { watch, statements, monthly, instrumentInfo } from "@/lib/tse/server";
import { keyFigures } from "@/lib/tse/fundamental";
import { guardBulk } from "@/lib/tse/guard";
import { bad } from "@/lib/server/http";
export const dynamic = "force-dynamic";

/** Statements from Codal (latest ن-۱۰), monthly sales (ن-۳۰), ratios and sector peers. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const g = await guardBulk(req, 20); if (g) return g;
  const { code } = await params;
  if (!/^\d{5,20}$/.test(code)) return bad("کد نماد نامعتبر است", 400);
  try {
    const s = await watch(); const r = s.byCode.get(code); if (!r) return bad("نماد پیدا نشد", 404);
    const [st, ma, info] = await Promise.all([statements(r.symbol).catch(() => null), monthly(r.symbol).catch(() => []), instrumentInfo(code).catch(() => null)]);
    const shares = info?.totalShares || r.shares;
    const peers = s.rows.filter((x) => x.kind === "stock" && x.sector === r.sector && x.close > 0)
      .sort((a, b) => b.marketCap - a.marketCap).slice(0, 15)
      .map((x) => ({ c: x.insCode, s: x.symbol, n: x.name, close: x.close, cp: x.closePct, cap: x.marketCap, pe: x.pe, eps: x.eps, val: x.value }));
    return NextResponse.json({ symbol: r.symbol, price: r.close || r.last, shares, statements: st, figures: st ? keyFigures(st, r.close || r.last, shares) : null, monthly: ma, peers, sectorPE: info?.sectorPE ?? null });
  } catch (e) { return bad(`دیتای بنیادی در دسترس نیست (${exchangeWhy(e)})`, 502); }
}
