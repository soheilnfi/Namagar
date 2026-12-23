import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";

const Cell = z.object({ symbol: z.string().max(60), tf: z.string().max(4), type: z.string().max(20).optional() });
const Body = z.object({ name: z.string().trim().min(1).max(40), data: z.object({ grid: z.enum(["1", "2", "2v", "3", "4", "6", "8", "9", "12", "16"]), sync: z.object({ symbol: z.boolean(), tf: z.boolean(), cross: z.boolean(), time: z.boolean().optional() }), cells: z.array(Cell).max(16) }) });
export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const r = await db.query("SELECT name, data FROM chart_multi WHERE user_id=$1 ORDER BY updated_at DESC", [u.id]);
  return NextResponse.json(r.rows);
}
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  await db.query("INSERT INTO chart_multi(user_id,name,data) VALUES($1,$2,$3) ON CONFLICT (user_id,name) DO UPDATE SET data=EXCLUDED.data, updated_at=now()", [u.id, p.data.name, JSON.stringify(p.data.data)]);
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await db.query("DELETE FROM chart_multi WHERE user_id=$1 AND name=$2", [u.id, req.nextUrl.searchParams.get("name") ?? ""]);
  return NextResponse.json({ ok: true });
}
