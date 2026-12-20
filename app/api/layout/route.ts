import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { TIMEFRAMES } from "@/lib/market/types";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";

import { TOOL_POINTS } from "@/lib/chart/engine";
import { byId } from "@/lib/chart/library";
import { TYPE_FA } from "@/lib/chart/transforms";

const Point = z.object({ t: z.number().finite(), p: z.number().finite() });
const Drawing = z.object({
  id: z.string().max(40), tool: z.enum(Object.keys(TOOL_POINTS) as [string, ...string[]]), a: Point, b: Point, more: z.array(Point).max(100).optional(),
  text: z.string().max(200).optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), dash: z.boolean().optional(), locked: z.boolean().optional(), hidden: z.boolean().optional(), width: z.number().min(1).max(12).optional(),
});
const known = (k: string) => byId.has(k) || k.startsWith("iran_");
const Params = z.record(z.string().max(20), z.number().finite()).optional();
const Settings = z.object({
  tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]),
  type: z.enum(Object.keys(TYPE_FA) as [string, ...string[]]),
  overlays: z.array(z.object({ id: z.string().max(40), kind: z.string().max(30).refine(known), period: z.number().int().min(1).max(500).optional(), params: Params, color: z.string().regex(/^#[0-9a-f]{6}$/i), hidden: z.boolean().optional(), src: z.string().max(40).optional(), tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]).optional() })).max(30),
  studies: z.array(z.object({ id: z.string().max(40), kind: z.string().max(30).refine(known), params: Params, hidden: z.boolean().optional(), src: z.string().max(40).optional(), tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]).optional() })).max(10),
  logScale: z.boolean(),
  scaleMode: z.enum(["price", "percent", "indexed"]).optional(),
  volumeProfile: z.boolean().optional(),
  box: z.number().min(0).optional(),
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
