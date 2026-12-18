import { NextRequest, NextResponse } from "next/server";
import { watch, clientHistory, codal } from "@/lib/tse/server";
import { guardBulk } from "@/lib/tse/guard";
import { bad } from "@/lib/server/http";
import { INSTRUMENTS } from "@/lib/market/instruments";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const g = await guardBulk(req, 60); if (g) return g;
  const { code } = await params;
  if (!/^\d{5,20}$/.test(code)) return bad("کد نماد نامعتبر است", 400);
  try {
    const s = await watch(); const r = s.byCode.get(code);
    if (!r) return bad("نماد پیدا نشد", 404);
    const [hist, letters] = await Promise.all([clientHistory(code).catch(() => []), codal(r.symbol).catch(() => [])]);
    const chart = INSTRUMENTS.find((i) => i.sources.some((x) => x.provider === "tsetmc" && x.ticker === code))?.symbol ?? null;
    return NextResponse.json({ at: s.at, row: r, history: hist, codal: letters.slice(0, 20), chart });
  } catch (e) { return bad(`دیتای نماد در دسترس نیست (${(e as Error).message})`, 502); }
}
