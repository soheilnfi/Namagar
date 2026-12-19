// Plans and prices (the live catalog) plus sale periods. Prices are in toman.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
import { getPlans, invalidatePlans } from "@/lib/billing/catalog";
import { LIMIT_FA, DEFAULT_PLANS } from "@/lib/billing/plans";
import { getSetting, putSetting } from "@/lib/server/settings";

export async function GET(req: NextRequest) {
  const s = await staff(req, "plans"); if (isErr(s)) return s;
  const plans = await getPlans();
  const subs = (await db.query("SELECT plan, count(*)::int n FROM subscriptions WHERE expires_at>now() GROUP BY plan")).rows;
  return NextResponse.json({ plans: plans.map((p) => ({ ...p, subscribers: subs.find((x) => x.plan === p.id)?.n ?? 0 })), periods: (await getSetting("billing")).periods, limitFa: LIMIT_FA, limitDefaults: DEFAULT_PLANS[0].limits });
}
const Limits = z.object(Object.fromEntries(Object.keys(LIMIT_FA).map((k) => [k, k === "pushAlerts" || k === "walkForward" ? z.boolean() : z.number().int().min(0).max(1_000_000)])));
const Plan = z.object({ id: z.string().regex(/^[a-z0-9_-]{2,30}$/), fa: z.string().trim().min(1).max(40), monthlyToman: z.number().int().min(0).max(1e10), limits: Limits,
  perks: z.array(z.string().trim().min(1).max(120)).max(20), active: z.boolean(), public: z.boolean(), position: z.number().int().min(0).max(1000) });
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("save"), plan: Plan }),
  z.object({ act: z.literal("delete"), id: z.string() }),
  z.object({ act: z.literal("periods"), periods: z.array(z.object({ months: z.number().int().min(1).max(36), fa: z.string().trim().min(1).max(30), discount: z.number().min(0).max(0.9) })).min(1).max(8) }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "plans"); if (isErr(s)) return s;
  if (s.role !== "admin" && s.role !== "finance") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر: " + p.error.issues[0]?.path.join(".") }, { status: 400 });
  const d = p.data;
  if (d.act === "save") {
    const x = d.plan; const before = (await db.query("SELECT * FROM plans WHERE id=$1", [x.id])).rows[0] ?? null;
    await db.query(`INSERT INTO plans(id,fa,monthly_toman,limits,perks,active,public,position,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,now())
      ON CONFLICT (id) DO UPDATE SET fa=EXCLUDED.fa, monthly_toman=EXCLUDED.monthly_toman, limits=EXCLUDED.limits, perks=EXCLUDED.perks, active=EXCLUDED.active, public=EXCLUDED.public, position=EXCLUDED.position, updated_at=now()`,
      [x.id, x.fa, x.monthlyToman, JSON.stringify(x.limits), JSON.stringify(x.perks), x.active, x.public, x.position]);
    await adminLog(s, "plan.save", `plan:${x.id}`, before, x);
  } else if (d.act === "delete") {
    const used = (await db.query("SELECT (SELECT count(*) FROM subscriptions WHERE plan=$1 AND expires_at>now()) + (SELECT count(*) FROM orgs WHERE plan=$1 AND expires_at>now()) AS n", [d.id])).rows[0].n;
    if (Number(used) > 0) return NextResponse.json({ error: `${used} مشترک فعال دارد؛ به‌جای حذف، «قابل خرید» را خاموش کنید` }, { status: 409 });
    const all = await getPlans(); if (all.filter((x) => !x.monthlyToman).length <= 1 && !all.find((x) => x.id === d.id)?.monthlyToman) return NextResponse.json({ error: "پلن رایگان آخر را نمی‌توان حذف کرد" }, { status: 409 });
    const before = (await db.query("DELETE FROM plans WHERE id=$1 RETURNING *", [d.id])).rows[0]; await adminLog(s, "plan.delete", `plan:${d.id}`, before, null);
  } else {
    const b = await getSetting("billing"); await putSetting("billing", { ...b, periods: d.periods }, s.id, s.ip);
  }
  invalidatePlans(); return NextResponse.json({ ok: true });
}
