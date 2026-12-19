import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GroupS, matches, countConds } from "@/lib/screener/eval";
import { universe } from "@/lib/screener/server";
import { currentUser } from "@/lib/server/auth";
import { userPlan } from "@/lib/billing/server";
import { freePlan } from "@/lib/billing/catalog";
import { bad, ip, limited } from "@/lib/server/http";

const Body = z.object({ group: GroupS, markets: z.array(z.enum(["crypto", "gold", "fx", "metal", "stock"])).max(5).default([]) });
export async function POST(req: NextRequest) {
  if (limited(`scr:${ip(req)}`, 60, 60_000)) return bad("درخواست زیاد است", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("فیلتر نامعتبر است");
  const u = await currentUser();
  const limits = u ? (await userPlan(u.id)).limits : (await freePlan()).limits;
  const n = countConds(p.data.group);
  if (n > limits.screenerConditions) return bad(n === Infinity ? "حداکثر ۳ سطح گروه‌بندی مجاز است" : `اشتراک شما حداکثر ${limits.screenerConditions} شرط دارد`, 402);
  const rows = (await universe()).filter((r) => (!p.data.markets.length || p.data.markets.includes(r.market as never)) && Object.keys(r.m).length && matches(p.data.group, r.m));
  // at most 300 rows leave the server (most traded first); the full universe never does
  const top = rows.length > 300 ? [...rows].sort((a, b) => (b.m.valueB ?? 0) - (a.m.valueB ?? 0)).slice(0, 300) : rows;
  return NextResponse.json({ rows: top, total: rows.length, maxConditions: limits.screenerConditions, asOf: Math.floor(Date.now() / 1000) });
}
