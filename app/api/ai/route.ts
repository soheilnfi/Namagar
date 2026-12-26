import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";
import { needsProof, PROOF_FIRST } from "@/lib/server/proof";
import { aiEnabled } from "@/lib/ai/provider";
import { answer, anonymize } from "@/lib/ai/assistant";
import { LIMITS } from "@/lib/script/lang";

export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ enabled: aiEnabled(), used: 0, limit: 0 });
  const used = (await db.query("SELECT requests FROM ai_usage WHERE user_id=$1 AND day=current_date", [u.id])).rows[0]?.requests ?? 0;
  return NextResponse.json({ enabled: aiEnabled(), used, limit: (await userPlan(u.id)).limits.aiPerDay });
}
const Body = z.object({ mode: z.enum(["ask", "script", "explain", "codal", "daily"]), text: z.string().max(2000).default(""), code: z.string().max(LIMITS.source).optional(), symbol: z.string().max(40).optional() });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("برای استفاده از دستیار وارد شوید", 401);
  if (!aiEnabled()) return bad("دستیار هوش مصنوعی هنوز راه‌اندازی نشده است", 503);
  if (limited(`ai:${u.id}`, 6, 60_000)) return bad("پرسش‌ها پشت سر هم زیاد است؛ یک دقیقه صبر کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const b = p.data;
  if ((b.mode === "ask" || b.mode === "script") && !b.text.trim()) return bad("پرسش خالی است");
  if (b.mode === "explain" && !b.code?.trim()) return bad("کدی برای توضیح نیست");
  if (b.mode === "codal" && !b.symbol?.trim()) return bad("نماد را بنویسید");
  if (await needsProof(u.id)) return bad(PROOF_FIRST, 403);
  const { limits, scope } = await userPlan(u.id);
  // reserve one request of today's quota before calling the model (cost is per call)
  const q = await db.query(`INSERT INTO ai_usage(user_id,day,requests) VALUES($1,current_date,1)
    ON CONFLICT (user_id,day) DO UPDATE SET requests=ai_usage.requests+1 WHERE ai_usage.requests < $2 RETURNING requests`, [u.id, limits.aiPerDay]);
  if (!q.rows[0]) return bad(`سقف روزانه‌ی دستیار ${scope} ${limits.aiPerDay} پرسش است`, 402);
  try {
    const a = await answer(b.mode, { text: b.text, code: b.code, symbol: b.symbol }, u.id);
    await db.query("UPDATE ai_usage SET tokens=tokens+$2 WHERE user_id=$1 AND day=current_date", [u.id, a.tokens]);
    if (Math.random() < 0.1) { // anonymous review sample, kept 30 days
      await db.query("INSERT INTO ai_samples(mode,question,answer,tools) VALUES($1,$2,$3,$4)", [b.mode, anonymize(b.text || b.symbol || ""), anonymize(a.text), a.tools]);
      await db.query("DELETE FROM ai_samples WHERE created_at < now() - interval '30 days'");
    }
    return NextResponse.json(a);
  } catch (e) {
    await db.query("UPDATE ai_usage SET requests=greatest(0,requests-1) WHERE user_id=$1 AND day=current_date", [u.id]); // failed calls don't count
    return bad((e as Error).message.slice(0, 200), 502);
  }
}
