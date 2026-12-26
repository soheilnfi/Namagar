import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { needsProof, PROOF_FIRST } from "@/lib/server/proof";
import { userPlan } from "@/lib/billing/server";
import { createKey, SCOPES } from "@/lib/server/apikeys";

export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const r = await db.query(`SELECT k.id,k.name,k.prefix,k.scopes,k.ips,k.created_at,k.last_used_at,
    coalesce((SELECT sum(count) FROM api_usage a WHERE a.key_id=k.id AND a.day > current_date - 30),0)::int AS used30,
    coalesce((SELECT count FROM api_usage a WHERE a.key_id=k.id AND a.day = current_date),0)::int AS today
    FROM api_keys k WHERE k.user_id=$1 AND k.revoked_at IS NULL ORDER BY k.id`, [u.id]);
  const { limits } = await userPlan(u.id);
  return NextResponse.json({ keys: r.rows, limit: limits.apiKeys, perMin: limits.apiPerMin });
}
const IpS = z.string().trim().regex(/^[0-9a-fA-F:.]+(\/\d{1,3})?$/);
const Body = z.object({ name: z.string().trim().min(1).max(40), scopes: z.array(z.enum(SCOPES)).min(1), ips: z.array(IpS).max(10).default([]) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`keys:${u.id}`, 10, 3600_000)) return bad("ساخت کلید زیاد است؛ بعداً امتحان کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  if (await needsProof(u.id)) return bad(PROOF_FIRST, 403);
  const { limits, scope } = await userPlan(u.id);
  const k = await createKey(u.id, p.data.name, [...new Set(p.data.scopes)], p.data.ips, limits.apiKeys);
  return k ? NextResponse.json(k) : bad(`سقف کلید API ${scope} ${limits.apiKeys} است`, 402);
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await db.query("UPDATE api_keys SET revoked_at=now() WHERE id=$1 AND user_id=$2", [Number(req.nextUrl.searchParams.get("id")), u.id]);
  return NextResponse.json({ ok: true });
}
