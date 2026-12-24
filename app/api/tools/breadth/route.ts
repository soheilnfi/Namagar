// Market breadth of Tehran stocks from our own board archive: how many rose and fell each day, and the lines built on that.
import { NextRequest, NextResponse } from "next/server";
import { breadthDays, breadthLines, wellCovered } from "@/lib/tse/archive";
import { bad, ip, limited } from "@/lib/server/http";
import { analysisLimits, getSetting } from "@/lib/server/settings";

export const dynamic = "force-dynamic";
const fin = (x: number) => (Number.isFinite(x) ? x : null);
let hit: { at: number; body: unknown } | null = null;

export async function GET(req: NextRequest) {
  if (limited(`breadth:${ip(req)}`, 30, 60_000)) return bad("درخواست زیاد است؛ یک دقیقه صبر کنید", 429);
  if (hit && Date.now() - hit.at < 60_000) return NextResponse.json(hit.body);
  try {
    const a = analysisLimits(await getSetting("analysis")); const all = await breadthDays(500); const days = wellCovered(all, a.breadthShare, a.breadthFloor); const l = breadthLines(days);
    const body = {
      days: days.map((x, i) => ({ ...x, t: Date.parse(`${x.d}T00:00:00Z`) / 1000, flat: x.n - x.up - x.down, ad: l.adLine[i], mcc: fin(l.mcclellan[i]), sum: fin(l.summation[i]) })),
      first: days[0]?.d ?? null, last: days[days.length - 1]?.d ?? null,
      // days that exist in the archive but hold too few stocks to speak for the market (a partial backfill)
      dropped: all.length - days.length,
    };
    hit = { at: Date.now(), body }; return NextResponse.json(body);
  } catch (e) { console.error("breadth", (e as Error).message); return bad("بایگانی تابلو در دسترس نیست", 502); }
}
