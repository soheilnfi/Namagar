import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";

export async function GET(req: NextRequest) {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const limit = Math.min(100, Number(req.nextUrl.searchParams.get("limit")) || 30);
  const r = await db.query("SELECT id,message,price::float8 AS price,read,link,created_at FROM alert_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2", [u.id, limit]);
  return NextResponse.json(r.rows);
}
/** Mark all as read. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await db.query("UPDATE alert_events SET read=true WHERE user_id=$1 AND NOT read", [u.id]);
  return NextResponse.json({ ok: true });
}
