// Technical summary of one symbol on several timeframes at once (the chart's side panel).
import { NextRequest, NextResponse } from "next/server";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { findInstrument } from "@/lib/market/instruments";
import { getSeries } from "@/lib/market/registry";
import { tfAvailable, type Timeframe } from "@/lib/market/types";
import { alignment, mtfRow, type MtfRow } from "@/lib/symbols/mtf";
import { bad, ip, limited } from "@/lib/server/http";

export const dynamic = "force-dynamic";
const TFS: Timeframe[] = ["15m", "1h", "4h", "1D", "1W"];
export async function GET(req: NextRequest) {
  if (limited(`mtf:${ip(req)}`, 40, 60_000)) return bad("درخواست زیاد است", 429);
  await syncInstruments();
  const inst = findInstrument(req.nextUrl.searchParams.get("symbol") || ""); if (!inst) return bad("نماد پیدا نشد", 404);
  // end-of-day symbols only have the timeframes their source serves
  const tfs = TFS.filter((tf) => tfAvailable(inst, tf));
  const rows = (await Promise.all(tfs.map((tf) => getSeries(inst.symbol, tf, 300).then((s) => mtfRow(tf, s.candles)).catch(() => null)))).filter((r): r is MtfRow => !!r);
  if (!rows.length) return bad("داده‌ی کافی برای این نماد نیست", 502);
  return NextResponse.json({ symbol: inst.symbol, rows, all: alignment(rows) }, { headers: { "Cache-Control": "private, max-age=30" } });
}
