import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";

export async function GET() { return NextResponse.json({ publicKey: process.env.VAPID_PUBLIC_KEY || null }); }
// Only real push-service endpoints are stored (no arbitrary URLs: the server will POST to them).
const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(push\.services\.mozilla\.com|fcm\.googleapis\.com|android\.googleapis\.com|notify\.windows\.com|push\.apple\.com|web\.push\.apple\.com)\//;
const Body = z.object({ endpoint: z.string().url().max(800).regex(PUSH_HOSTS), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("bad subscription");
  await db.query("INSERT INTO push_subscriptions(endpoint,user_id,p256dh,auth) VALUES($1,$2,$3,$4) ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth",
    [p.data.endpoint, u.id, p.data.keys.p256dh, p.data.keys.auth]);
  return NextResponse.json({ ok: true });
}
