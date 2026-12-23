import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { DrawStyle, NamedLayout } from "@/lib/chart/layoutSchema";

// Named chart layouts and drawing style templates (kind = layout | drawstyle).
const Kind = z.enum(["layout", "drawstyle"]);
const Body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("layout"), name: z.string().trim().min(1).max(40), data: NamedLayout }),
  z.object({ kind: z.literal("drawstyle"), name: z.string().trim().min(1).max(40), data: DrawStyle }),
]);
const LIMIT = 50;

async function list(userId: number, kind: string) {
  const r = await db.query("SELECT name, data FROM chart_saved WHERE user_id=$1 AND kind=$2 ORDER BY updated_at DESC", [userId, kind]);
  return NextResponse.json(r.rows);
}
export async function GET(req: NextRequest) {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const k = Kind.safeParse(req.nextUrl.searchParams.get("kind")); if (!k.success) return bad("درخواست نامعتبر است");
  return list(u.id, k.data);
}
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  const { kind, name, data } = p.data;
  const n = await db.query("SELECT count(*)::int n FROM chart_saved WHERE user_id=$1 AND kind=$2 AND name<>$3", [u.id, kind, name]);
  if (n.rows[0].n >= LIMIT) return bad(`حداکثر ${LIMIT} مورد`);
  // only one default template per tool
  if (kind === "drawstyle" && data.def) await db.query("UPDATE chart_saved SET data = data - 'def' WHERE user_id=$1 AND kind='drawstyle' AND data->>'tool'=$2", [u.id, data.tool]);
  await db.query("INSERT INTO chart_saved(user_id,kind,name,data) VALUES($1,$2,$3,$4) ON CONFLICT (user_id,kind,name) DO UPDATE SET data=EXCLUDED.data, updated_at=now()", [u.id, kind, name, JSON.stringify(data)]);
  return list(u.id, kind);
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const k = Kind.safeParse(req.nextUrl.searchParams.get("kind")); if (!k.success) return bad("درخواست نامعتبر است");
  await db.query("DELETE FROM chart_saved WHERE user_id=$1 AND kind=$2 AND name=$3", [u.id, k.data, req.nextUrl.searchParams.get("name") ?? ""]);
  return list(u.id, k.data);
}
