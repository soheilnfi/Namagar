import { NextRequest, NextResponse } from "next/server";
import { getSeries } from "@/lib/market/registry";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";
import { evalFormula, parseFormula, symbolsOf } from "@/lib/chart/formula";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const raw = (q.get("symbol") || "").toUpperCase();
  const tf = (q.get("tf") || "1D") as Timeframe;
  const limit = Math.max(10, Math.min(1000, Number(q.get("limit")) || 500));
  if (!TIMEFRAMES.includes(tf)) return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  try {
    if (raw.startsWith("=")) { // formula symbol: spread, ratio, synthetic price
      const node = parseFormula(raw); const syms = [...symbolsOf(node)];
      if (syms.length > 4) return NextResponse.json({ error: "حداکثر ۴ نماد در فرمول" }, { status: 400 });
      const parts = await Promise.all(syms.map((s) => getSeries(s, tf, limit)));
      const candles = evalFormula(node, Object.fromEntries(parts.map((p) => [p.symbol, p.candles])));
      const fresh = parts.some((p) => p.freshness === "eod") ? "eod" : parts.every((p) => p.freshness === "live") ? "live" : "delayed";
      return NextResponse.json({ symbol: raw, tf, candles, source: parts.map((p) => p.source).join("+"), freshness: fresh, asOf: Math.min(...parts.map((p) => p.asOf)) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!/^[A-Z0-9_]{3,30}$/.test(raw)) return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
    return NextResponse.json(await getSeries(raw, tf, limit), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: raw.startsWith("=") ? 400 : 502 });
  }
}
