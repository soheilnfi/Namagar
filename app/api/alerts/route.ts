import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";
import { GOLD_ITEMS } from "@/lib/market/gold";
import { ALERT_KINDS, TSE_KINDS } from "@/lib/alerts/eval";
import { userPlan } from "@/lib/billing/server";
import { watch } from "@/lib/tse/server";

export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const r = await db.query("SELECT id,symbol,kind,value::float8 AS value,note,repeat,cooldown_sec,expires_at,channels,active,last_fired_at,created_at FROM alerts WHERE user_id=$1 ORDER BY created_at DESC", [u.id]);
  const plan = await userPlan(u.id);
  if (r.rows.some((a) => a.symbol.startsWith("TSE_"))) await watch().catch(() => null); // fills stock names
  for (const a of r.rows) a.name = findInstrument(a.symbol)?.nameFa ?? a.symbol;
  return NextResponse.json({ alerts: r.rows, limit: plan.limits.alerts, plan: plan.id, push: plan.limits.pushAlerts });
}
const Body = z.object({
  symbol: z.string().max(30), kind: z.enum(ALERT_KINDS),
  value: z.number().finite(), note: z.string().max(200).default(""), repeat: z.boolean().default(false),
  cooldownMin: z.number().int().min(1).max(7 * 1440).default(60), expiresDays: z.number().int().min(1).max(365).optional(),
  channels: z.array(z.enum(["inapp", "push", "webhook"])).min(1).default(["inapp"]),
});
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر است");
  const a = p.data; const inst = findInstrument(a.symbol); if (!inst) return bad("نماد ناشناخته است");
  if (a.kind.startsWith("bubble") && !GOLD_ITEMS.some((g) => g.symbol === inst.symbol)) return bad("هشدار حباب فقط برای سکه و طلا است");
  if (TSE_KINDS.includes(a.kind) && !inst.sources.some((x) => x.provider === "tsetmc")) return bad("هشدار صف و ورود پول فقط برای نمادهای بورس تهران است");
  const plan = await userPlan(u.id);
  if (a.channels.includes("push") && !plan.limits.pushAlerts) return bad("اعلان مرورگر در اشتراک پایه و بالاتر است", 402);
  // limit check and insert in one statement, so parallel requests cannot pass the cap
  const r = await db.query(
    `INSERT INTO alerts(user_id,symbol,kind,value,note,repeat,cooldown_sec,expires_at,channels)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9 WHERE (SELECT count(*) FROM alerts WHERE user_id=$1 AND active) < $10 RETURNING id`,
    [u.id, inst.symbol, a.kind, a.value, a.note, a.repeat, a.cooldownMin * 60, a.expiresDays ? new Date(Date.now() + a.expiresDays * 864e5) : null, a.channels, plan.limits.alerts]);
  if (!r.rows[0]) return bad(`سقف هشدار فعال در اشتراک شما ${plan.limits.alerts} است`, 402);
  return NextResponse.json({ id: r.rows[0].id });
}
