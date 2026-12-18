import { NextRequest } from "next/server";
import { limited, ip, bad } from "@/lib/server/http";
import { currentUser } from "@/lib/server/auth";

/** Whole-market tables are the cheapest target for bulk scraping (spec §4): tighter per-IP and per-user limits. */
export async function guardBulk(req: NextRequest, perMin = 30) {
  const u = await currentUser().catch(() => null);
  const key = u ? `u:${u.id}` : `ip:${ip(req)}`;
  if (limited(`tse:${key}`, u ? perMin : Math.ceil(perMin / 2), 60_000)) return bad("درخواست‌ها زیاد است، کمی بعد دوباره امتحان کنید", 429);
  return null;
}
