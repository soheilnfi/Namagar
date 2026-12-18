import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { health } from "@/lib/market/registry";
import { feedCount } from "@/lib/server/live";

export const dynamic = "force-dynamic";
// Liveness + data freshness. Polled by the uptime monitor; no secrets here.
export async function GET() {
  let dbOk = false;
  try { await db.query("SELECT 1"); dbOk = true; } catch {}
  let archive: { symbol: string; tf: string; last: string }[] = [];
  if (dbOk) archive = (await db.query("SELECT symbol, tf, max(t)::text AS last FROM candles GROUP BY 1,2 ORDER BY 1,2")).rows;
  return NextResponse.json({ ok: dbOk, db: dbOk, liveFeeds: feedCount(), providers: health, archive }, { status: dbOk ? 200 : 503 });
}
