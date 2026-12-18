import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { GroupS } from "@/lib/screener/eval";
import { userPlan } from "@/lib/billing/server";

export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json([]);
  const r = await db.query("SELECT id,name,definition FROM saved_screeners WHERE user_id=$1 ORDER BY created_at DESC", [u.id]);
  return NextResponse.json(r.rows);
}
const Body = z.object({ name: z.string().trim().min(1).max(60), definition: z.object({ group: GroupS, markets: z.array(z.string().max(10)).max(5) }) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("برای ذخیره وارد شوید", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const { limits } = await userPlan(u.id);
  const r = await db.query(`INSERT INTO saved_screeners(user_id,name,definition) SELECT $1,$2,$3 WHERE (SELECT count(*) FROM saved_screeners WHERE user_id=$1) < $4 RETURNING id`,
    [u.id, p.data.name, JSON.stringify(p.data.definition), limits.screenerSaved]);
  if (!r.rows[0]) return bad(`سقف فیلتر ذخیره‌شده در اشتراک شما ${limits.screenerSaved} است`, 402);
  return NextResponse.json({ id: r.rows[0].id });
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return bad("bad id");
  await db.query("DELETE FROM saved_screeners WHERE id=$1 AND user_id=$2", [id, u.id]);
  return NextResponse.json({ ok: true });
}
