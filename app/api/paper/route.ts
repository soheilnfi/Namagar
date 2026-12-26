import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";
import { valuation } from "@/lib/server/paper";

const START: Record<"IRT" | "USDT", number> = { IRT: 100_000_000, USDT: 10_000 };
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ accounts: [], limit: 0 });
  const r = await db.query("SELECT a.id,a.name,a.currency,a.contest_id,c.title AS contest FROM paper_accounts a LEFT JOIN contests c ON c.id=a.contest_id WHERE a.user_id=$1 ORDER BY a.id", [u.id]);
  const accounts = await Promise.all(r.rows.map(async (a) => ({ id: Number(a.id), name: a.name, currency: a.currency, contest: a.contest, ...(await valuation(Number(a.id))) })));
  return NextResponse.json({ accounts, limit: (await userPlan(u.id)).limits.paperAccounts });
}
const Body = z.object({ name: z.string().trim().min(1).max(40), currency: z.enum(["IRT", "USDT"]) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("وارد شوید", 401);
  if (limited(`paperacc:${u.id}`, 10, 60_000)) return bad("درخواست زیاد است", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const { limits, scope } = await userPlan(u.id); const init = START[p.data.currency];
  const r = await db.query("INSERT INTO paper_accounts(user_id,name,currency,initial,cash) SELECT $1,$2,$3,$4,$4 WHERE (SELECT count(*) FROM paper_accounts WHERE user_id=$1 AND contest_id IS NULL) < $5 RETURNING id",
    [u.id, p.data.name, p.data.currency, init, limits.paperAccounts]);
  if (!r.rows[0]) return bad(`سقف حساب مجازی ${scope} ${limits.paperAccounts} است`, 402);
  return NextResponse.json({ id: Number(r.rows[0].id) });
}
