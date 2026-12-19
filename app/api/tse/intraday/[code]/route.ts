import { NextRequest, NextResponse } from "next/server";
import { watch, trades } from "@/lib/tse/server";
import { largeTrades } from "@/lib/tse/extra";
import { queueSeries, queueSpeed, bookEvents, type Snap } from "@/lib/tse/intraday";
import { guardBulk } from "@/lib/tse/guard";
import { bad } from "@/lib/server/http";
import { db } from "@/lib/server/db";
export const dynamic = "force-dynamic";

/** Today's trades and order-book behaviour for one stock. Snapshots come from scripts/tse-collect. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const g = await guardBulk(req, 60); if (g) return g;
  const { code } = await params;
  if (!/^\d{5,20}$/.test(code)) return bad("کد نماد نامعتبر است", 400);
  const r = (await watch().catch(() => null))?.byCode.get(code);
  const [ts, book] = await Promise.all([
    trades(code).catch(() => null),
    // the latest session in storage (today, or the last trading day)
    db.query(`SELECT extract(epoch from t)::float8 AS t, last::float8 AS last, volume::float8 AS volume, levels FROM tse_book
              WHERE ins_code=$1 AND t >= (SELECT date_trunc('day', max(t) AT TIME ZONE 'Asia/Tehran') AT TIME ZONE 'Asia/Tehran' FROM tse_book WHERE ins_code=$1) ORDER BY t`, [code])
      .then((q) => q.rows as Snap[]).catch(() => [] as Snap[]),
  ]);
  const series = r ? queueSeries(book, r.maxAllowed, r.minAllowed) : [];
  return NextResponse.json({
    trades: ts?.slice(0, 80) ?? null, tradeCount: ts?.length ?? 0, large: ts ? largeTrades(ts).slice(0, 20) : [],
    queue: series, speed: queueSpeed(series), events: bookEvents(book).slice(0, 30), snapshots: book.length,
  }, { headers: { "Cache-Control": "private, max-age=15" } });
}
