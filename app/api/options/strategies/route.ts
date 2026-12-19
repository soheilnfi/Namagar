import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { seal, open } from "@/lib/server/crypto";

// Saved option strategies. The whole payload (name, underlying, legs) is encrypted like portfolios:
// a database dump alone does not reveal anyone's positions.
const MAX = 30;
const LegS = z.object({ id: z.string().max(40), label: z.string().max(40), type: z.enum(["call", "put", "stock"]), side: z.union([z.literal(1), z.literal(-1)]),
  qty: z.number().int().min(1).max(100), strike: z.number().min(0).finite(), premium: z.number().min(0).finite() });
const Body = z.object({ name: z.string().trim().min(1).max(60), underlying: z.string().max(30), expiry: z.string().max(12), rate: z.number().min(0).max(100), legs: z.array(LegS).min(1).max(8) });
type Strategy = z.infer<typeof Body>;

export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json([]);
  const r = await db.query("SELECT id,payload,created_at FROM option_strategies WHERE user_id=$1 ORDER BY created_at DESC", [u.id]);
  return NextResponse.json(r.rows.map((x) => ({ id: x.id, created: x.created_at, ...open<Strategy>(x.payload, `s:${x.id}`) })));
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("برای ذخیره وارد شوید", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const id = randomUUID();
  const r = await db.query("INSERT INTO option_strategies(id,user_id,payload) SELECT $1,$2,$3 WHERE (SELECT count(*) FROM option_strategies WHERE user_id=$2) < $4 RETURNING id",
    [id, u.id, seal(p.data, `s:${id}`), MAX]);
  if (!r.rows[0]) return bad(`حداکثر ${MAX} استراتژی را می‌شود ذخیره کرد`, 402);
  return NextResponse.json({ id });
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return bad("bad id");
  await db.query("DELETE FROM option_strategies WHERE id=$1 AND user_id=$2", [id, u.id]);
  return NextResponse.json({ ok: true });
}
