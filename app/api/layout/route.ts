import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";

const Point = z.object({ t: z.number().finite(), p: z.number().finite() });
const Drawing = z.object({ id: z.string().max(40), tool: z.enum(["trend", "ray", "hline", "vline", "rect", "fib"]), a: Point, b: Point });
const Settings = z.object({
  tf: z.enum(["1m", "5m", "15m", "1h", "4h", "1D", "1W"]),
  type: z.enum(["candles", "bars", "line", "area", "heikin"]),
  overlays: z.array(z.object({ id: z.string().max(20), kind: z.enum(["sma", "ema", "bb"]), period: z.number().int().min(2).max(500), color: z.string().regex(/^#[0-9a-f]{6}$/i) })).max(10),
  studies: z.array(z.object({ id: z.string().max(20), kind: z.enum(["rsi", "macd"]) })).max(4),
  logScale: z.boolean(),
});
const Body = z.union([
  z.object({ symbol: z.string(), drawings: z.array(Drawing).max(300) }),
  z.object({ settings: Settings }),
]);

export async function GET(req: NextRequest) {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const symbol = (req.nextUrl.searchParams.get("symbol") || "").toUpperCase();
  const r = await db.query("SELECT symbol,data FROM chart_layouts WHERE user_id=$1 AND symbol = ANY($2)", [u.id, ["*", symbol]]);
  const by = Object.fromEntries(r.rows.map((x) => [x.symbol, x.data]));
  return NextResponse.json({ settings: by["*"] ?? null, drawings: by[symbol]?.drawings ?? null });
}

export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("bad request");
  let key: string, data: unknown;
  if ("settings" in p.data) { key = "*"; data = p.data.settings; }
  else { const i = findInstrument(p.data.symbol); if (!i) return bad("unknown symbol"); key = i.symbol; data = { drawings: p.data.drawings }; }
  await db.query(
    "INSERT INTO chart_layouts(user_id,symbol,data) VALUES($1,$2,$3) ON CONFLICT (user_id,symbol) DO UPDATE SET data=EXCLUDED.data, updated_at=now()",
    [u.id, key, JSON.stringify(data)]);
  return NextResponse.json({ ok: true });
}
