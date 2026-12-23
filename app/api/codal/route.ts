import { exchangeWhy } from "@/lib/market/errors";
import { NextRequest, NextResponse } from "next/server";
import { codal } from "@/lib/tse/server";
import { guardBulk } from "@/lib/tse/guard";
import { bad } from "@/lib/server/http";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const g = await guardBulk(req); if (g) return g;
  const sym = req.nextUrl.searchParams.get("symbol")?.trim().slice(0, 20) || undefined;
  const page = Math.min(50, Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1));
  try { return NextResponse.json({ letters: await codal(sym, page) }); }
  catch (e) { return bad(`کدال در دسترس نیست (${exchangeWhy(e)})`, 502); }
}
