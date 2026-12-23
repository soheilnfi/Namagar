import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";

const Ind = z.object({ id: z.string().max(60), kind: z.string().max(30), period: z.number().optional(), params: z.record(z.string(), z.number()).optional(), color: z.string().max(20).optional(), hidden: z.boolean().optional() });
const Body = z.object({ name: z.string().trim().min(1).max(40), data: z.object({ overlays: z.array(Ind).max(30), studies: z.array(Ind).max(10) }) });
export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const r = await db.query("SELECT id, name, data FROM chart_templates WHERE user_id=$1 ORDER BY name", [u.id]);
  return NextResponse.json(r.rows.map((x) => ({ ...x, id: Number(x.id) })));
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  const n = await db.query("SELECT count(*)::int n FROM chart_templates WHERE user_id=$1", [u.id]); if (n.rows[0].n >= 50) return bad("حداکثر ۵۰ قالب");
  await db.query("INSERT INTO chart_templates(user_id,name,data) VALUES($1,$2,$3) ON CONFLICT (user_id,name) DO UPDATE SET data=EXCLUDED.data", [u.id, p.data.name, JSON.stringify(p.data.data)]);
  return GET();
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await db.query("DELETE FROM chart_templates WHERE id=$1 AND user_id=$2", [Number(req.nextUrl.searchParams.get("id")), u.id]);
  return GET();
}
