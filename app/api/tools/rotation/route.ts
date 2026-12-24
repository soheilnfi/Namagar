// Relative rotation: Tehran sectors against the whole market (from the board archive), or the main assets against a
// benchmark the user picks (from daily candles). Formula and its limits: lib/market/rrg.ts.
import { NextRequest, NextResponse } from "next/server";
import { sectorIndex } from "@/lib/tse/archive";
import { sectorName } from "@/lib/tse/sectors";
import { mainAssets, type Unit } from "@/lib/server/assets";
import { lastDay, sharedDays } from "@/lib/market/intermarket";
import { quadrantOf, rrg, rrgHave, rrgNeed, RRG_PRESETS } from "@/lib/market/rrg";
import { bad, ip, limited } from "@/lib/server/http";
import { analysisLimits, getSetting } from "@/lib/server/settings";

export const dynamic = "force-dynamic";
const TAIL = 8;
type Preset = keyof typeof RRG_PRESETS;

export async function GET(req: NextRequest) {
  if (limited(`rotation:${ip(req)}`, 40, 60_000)) return bad("درخواست زیاد است؛ یک دقیقه صبر کنید", 429);
  const q = req.nextUrl.searchParams; const pk = (q.get("preset") ?? "mid") as Preset; const p = RRG_PRESETS[pk]; if (!p) return bad("بازه‌ی نامعتبر");
  const need = rrgNeed(p); const base = { preset: pk, params: p, need, tail: TAIL };
  try {
    if (q.get("universe") === "assets") {
      const { assets, failed, unit } = await mainAssets(q.get("unit") === "own" ? "own" : ("irt" as Unit));
      if (assets.length < 2) return bad("قیمت دارایی‌ها در دسترس نیست", 502);
      const bench = assets.find((a) => a.symbol === q.get("bench")) ?? assets.find((a) => a.symbol === "USDIRT") ?? assets[0];
      const items = assets.filter((a) => a !== bench).map((a) => {
        // only days both traded: the stock index and the coin rest on Fridays, crypto does not
        const days = sharedDays([a.days, bench.days]); const m = days.map((d) => a.days.get(d)!), b = days.map((d) => bench.days.get(d)!);
        const tail = rrg(m, b, p, TAIL); return { key: a.symbol, fa: a.fa, link: a.link, have: rrgHave(m, b), tail, quadrant: tail.length ? quadrantOf(tail[tail.length - 1]) : null };
      });
      return NextResponse.json({ ...base, universe: "assets", unit, failed, bench: { key: bench.symbol, fa: bench.fa }, benches: assets.map((a) => ({ key: a.symbol, fa: a.fa })),
        have: Math.max(0, ...items.map((i) => i.have)), from: null, asOf: lastDay(bench.days) * 86400, items });
    }
    const a = analysisLimits(await getSetting("analysis")); const s = await sectorIndex(400, a.breadthShare, a.breadthFloor);
    const items = s.sectors.map((x) => { const tail = rrg(x.values, s.market, p, TAIL); return { key: x.sector, fa: sectorName(x.sector), link: null, have: rrgHave(x.values, s.market), n: x.n, value: x.value, tail, quadrant: tail.length ? quadrantOf(tail[tail.length - 1]) : null }; })
      .sort((a, b) => b.value - a.value);
    const lastD = s.days[s.days.length - 1];
    return NextResponse.json({ ...base, universe: "sectors", bench: { key: "", fa: "کل بازار" }, have: s.days.length, from: s.days[0] ?? null, dropped: s.dropped, asOf: lastD ? Date.parse(`${lastD}T00:00:00Z`) / 1000 : null, items });
  } catch (e) { console.error("rotation", (e as Error).message); return bad("داده در دسترس نیست", 502); }
}
