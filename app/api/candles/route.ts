import { NextRequest, NextResponse } from "next/server";
import { getSeries } from "@/lib/market/registry";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const symbol = (q.get("symbol") || "").toUpperCase();
  const tf = (q.get("tf") || "1D") as Timeframe;
  const limit = Math.max(10, Math.min(1000, Number(q.get("limit")) || 500));
  if (!TIMEFRAMES.includes(tf) || !/^[A-Z0-9_]{3,30}$/.test(symbol)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json(await getSeries(symbol, tf, limit), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
