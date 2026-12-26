import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { GroupS } from "@/lib/screener/eval";
import { prepare } from "@/lib/screener/server";
import { userPlan } from "@/lib/billing/server";

const Def = z.object({ group: GroupS, markets: z.array(z.string().max(10)).max(6), code: z.string().max(3000).optional() });
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f‪-‮⁦-⁩]/g, "").trim(); // control and bidi-override characters
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json([]);
  const r = await db.query("SELECT id,name,definition,visibility,share_token,description,category,copies FROM saved_screeners WHERE user_id=$1 ORDER BY created_at DESC", [u.id]);
  return NextResponse.json(r.rows);
}
const Body = z.object({ name: z.string().trim().min(1).max(60), definition: Def });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("برای ذخیره وارد شوید", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  try { prepare(p.data.definition); } catch (e) { return bad((e as Error).message); }
  const { limits, scope } = await userPlan(u.id);
  const r = await db.query(`INSERT INTO saved_screeners(user_id,name,definition) SELECT $1,$2,$3 WHERE (SELECT count(*) FROM saved_screeners WHERE user_id=$1) < $4 RETURNING id`,
    [u.id, clean(p.data.name), JSON.stringify(p.data.definition), limits.screenerSaved]);
  if (!r.rows[0]) return bad(`سقف فیلتر ذخیره‌شده ${scope} ${limits.screenerSaved} است`, 402);
  return NextResponse.json({ id: r.rows[0].id });
}
/** Edit: definition, name, sharing (private / link / public), description, category. */
const Patch = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(60).optional(), definition: Def.optional(), visibility: z.enum(["private", "link", "public"]).optional(),
  description: z.string().max(1000).optional(), category: z.enum(["inflow", "breakout", "value", "trend", "options", "crypto", "other"]).nullable().optional() });
export async function PATCH(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Patch.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const d = p.data;
  if (d.definition) try { prepare(d.definition); } catch (e) { return bad((e as Error).message); }
  const token = d.visibility && d.visibility !== "private" ? randomBytes(9).toString("base64url") : null;
  const r = await db.query(`UPDATE saved_screeners SET name=COALESCE($3,name), definition=COALESCE($4,definition), visibility=COALESCE($5,visibility),
      share_token=CASE WHEN $5::text IS NULL THEN share_token WHEN $5='private' THEN NULL ELSE COALESCE(share_token,$6) END,
      description=COALESCE($7,description), category=CASE WHEN $9 THEN $8 ELSE category END, updated_at=now()
    WHERE id=$1 AND user_id=$2 RETURNING share_token, visibility`,
    [d.id, u.id, d.name ? clean(d.name) : null, d.definition ? JSON.stringify(d.definition) : null, d.visibility ?? null, token, d.description != null ? clean(d.description) : null, d.category ?? null, d.category !== undefined]);
  if (!r.rows[0]) return bad("not found", 404);
  return NextResponse.json(r.rows[0]);
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return bad("bad id");
  await db.query("DELETE FROM saved_screeners WHERE id=$1 AND user_id=$2", [id, u.id]);
  return NextResponse.json({ ok: true });
}
