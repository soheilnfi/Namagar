import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";

import { Drawing, Settings } from "@/lib/chart/layoutSchema";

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
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  let key: string, data: unknown;
  if ("settings" in p.data) { key = "*"; data = p.data.settings; }
  else { const i = findInstrument(p.data.symbol); if (!i) return bad("این نماد پیدا نشد"); key = i.symbol; data = { drawings: p.data.drawings }; }
  await db.query(
    "INSERT INTO chart_layouts(user_id,symbol,data) VALUES($1,$2,$3) ON CONFLICT (user_id,symbol) DO UPDATE SET data=EXCLUDED.data, updated_at=now()",
    [u.id, key, JSON.stringify(data)]);
  return NextResponse.json({ ok: true });
}
