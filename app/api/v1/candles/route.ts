import { NextResponse } from "next/server";
import { api } from "@/lib/server/apikeys";
import { getSeries } from "@/lib/market/registry";
import { findInstrument } from "@/lib/market/instruments";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";
export const GET = api("data:read", async (req) => {
  const q = req.nextUrl.searchParams; const symbol = (q.get("symbol") || "").toUpperCase(); const tf = (q.get("tf") || "1D") as Timeframe;
  const limit = Math.max(1, Math.min(1000, Number(q.get("limit")) || 300));
  if (!TIMEFRAMES.includes(tf)) return NextResponse.json({ error: "tf must be one of " + TIMEFRAMES.join(",") }, { status: 400 });
  const inst = findInstrument(symbol); if (!inst) return NextResponse.json({ error: "unknown symbol" }, { status: 404 });
  if (inst.market === "stock" && process.env.API_TSE_ENABLED !== "1") return NextResponse.json({ error: "Tehran exchange data is not available over the API (redistribution licence pending)" }, { status: 403 });
  const s = await getSeries(inst.symbol, tf, limit);
  return NextResponse.json({ symbol: s.symbol, tf, source: s.source, freshness: s.freshness, asOf: s.asOf, candles: s.candles });
});
