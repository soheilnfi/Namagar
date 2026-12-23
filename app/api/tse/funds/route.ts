import { exchangeWhy } from "@/lib/market/errors";
import { NextRequest, NextResponse } from "next/server";
import { fundsBonds } from "@/lib/tse/server";
import { guardBulk } from "@/lib/tse/guard";
import { bad } from "@/lib/server/http";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const g = await guardBulk(req); if (g) return g;
  try { return NextResponse.json(await fundsBonds(), { headers: { "Cache-Control": "private, max-age=15" } }); }
  catch (e) { return bad(`دیتای صندوق‌ها در دسترس نیست (${exchangeWhy(e)})`, 502); }
}
