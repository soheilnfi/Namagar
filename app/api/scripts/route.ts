import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";
import { listScripts, saveScript } from "@/lib/server/scripts";
import { LIMITS } from "@/lib/script/lang";

export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ scripts: [], limit: 0 });
  return NextResponse.json({ scripts: await listScripts(u.id), limit: (await userPlan(u.id)).limits.scripts });
}
const Body = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(60), code: z.string().max(LIMITS.source) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("برای ذخیره وارد شوید", 401);
  if (limited(`script:${u.id}`, 60, 60_000)) return bad("درخواست زیاد است", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const { limits, scope } = await userPlan(u.id);
  const r = await saveScript(u.id, { name: p.data.name, code: p.data.code }, limits.scripts, p.data.id);
  if (!r) return bad(p.data.id ? "اسکریپت پیدا نشد" : `سقف اسکریپت ${scope} ${limits.scripts} است`, p.data.id ? 404 : 402);
  return NextResponse.json(r);
}
