import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GroupS } from "@/lib/screener/eval";
import { prepare, run } from "@/lib/screener/server";
import { currentUser } from "@/lib/server/auth";
import { guestLimits, userPlan } from "@/lib/billing/server";
import { bad, ip, limited } from "@/lib/server/http";

const MK = z.enum(["crypto", "gold", "fx", "metal", "commodity", "stock"]);
const Body = z.object({ group: GroupS, markets: z.array(MK).max(6).default([]), code: z.string().max(3000).optional() });
export async function POST(req: NextRequest) {
  if (limited(`scr:${ip(req)}`, 60, 60_000)) return bad("درخواست زیاد است", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("فیلتر نامعتبر است");
  const u = await currentUser();
  const plan = u ? await userPlan(u.id) : null; const limits = plan?.limits ?? await guestLimits();
  let f; try { f = prepare(p.data); } catch (e) { return bad((e as Error).message); }
  if (f.conditions > limits.screenerConditions) return bad(`سقف شرط فیلتر ${plan?.scope ?? "بدون ورود"} ${limits.screenerConditions} است (این فیلتر ${f.conditions} شرط دارد)`, 402);
  const rows = await run(f);
  // at most 300 rows leave the server (most traded first); the full universe and raw variables never do
  const top = (rows.length > 300 ? [...rows].sort((a, b) => (b.m.valueB ?? 0) - (a.m.valueB ?? 0)).slice(0, 300) : rows).map(({ v: _v, ...r }) => r);
  return NextResponse.json({ rows: top, total: rows.length, maxConditions: limits.screenerConditions, asOf: Math.floor(Date.now() / 1000) });
}
