import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";
import { TIMEFRAMES } from "@/lib/market/types";

// Read-only chart snapshot behind an unguessable link (128-bit id). Anyone with the link sees it; it is not listed anywhere.
const Body = z.object({
  symbol: z.string().max(40), tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]), type: z.string().max(20),
  overlays: z.array(z.any()).max(30), studies: z.array(z.any()).max(10), drawings: z.array(z.any()).max(300), note: z.string().max(500).optional(),
});
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  if (limited(`share:${ip(req)}`, 20, 3600_000)) return bad("too many", 429);
  const raw = await req.json().catch(() => null); if (JSON.stringify(raw ?? "").length > 200_000) return bad("too large", 413);
  const p = Body.safeParse(raw); if (!p.success || !findInstrument(p.data.symbol)) return bad("درخواست نامعتبر است");
  const u = await currentUser(); const id = randomBytes(16).toString("base64url");
  await db.query("INSERT INTO chart_shares(id,user_id,data) VALUES($1,$2,$3)", [id, u?.id ?? null, JSON.stringify({ ...p.data, symbol: p.data.symbol.toUpperCase() })]);
  return NextResponse.json({ id, url: `/s/${id}` });
}
