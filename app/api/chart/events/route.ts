import { NextRequest, NextResponse } from "next/server";
import { findInstrument, tseCode } from "@/lib/market/instruments";
import { adjustments } from "@/lib/market/providers/tsetmc";
import { codal } from "@/lib/tse/server";
import { jalaliToGregorian } from "@/lib/tse/jalali";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

// Event markers for the chart: dividends/capital increases (from tsetmc's adjustment list), Codal letters,
// and the signed-in user's own filled orders. Each source fails soft: a missing one just shows fewer markers.
type Ev = { t: number; kind: "dividend" | "capital" | "codal" | "buy" | "sell"; label: string; url?: string };
const toFa = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
export async function GET(req: NextRequest) {
  const symbol = (req.nextUrl.searchParams.get("symbol") || "").toUpperCase();
  const inst = findInstrument(symbol); if (!inst) return NextResponse.json({ error: "این نماد پیدا نشد" }, { status: 400 });
  const out: Ev[] = [];
  const code = tseCode(symbol);
  if (code) {
    const base = process.env.TSETMC_API || "https://cdn.tsetmc.com";
    const adj = await adjustments(base, code).catch(() => []);
    for (const a of adj) {
      const s = String(a.date); const t = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 1000;
      const ratio = a.raw / a.adjusted; // >1.15 → capital increase (share count grew); otherwise a cash dividend
      out.push(ratio > 1.15 ? { t, kind: "capital", label: `افزایش سرمایه (ضریب ${ratio.toFixed(2)})` } : { t, kind: "dividend", label: `سود نقدی ${Math.round(a.raw - a.adjusted).toLocaleString("fa-IR")} ریال` });
    }
    const faSym = inst.nameFa.split("—")[0].trim();
    const letters = await codal(faSym).catch(() => []);
    for (const l of letters.slice(0, 40)) {
      const m = /(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(toFa(l.published)); if (!m) continue;
      out.push({ t: Math.floor(jalaliToGregorian(+m[1], +m[2], +m[3]).getTime() / 1000), kind: "codal", label: l.title, url: l.url });
    }
  }
  const u = await currentUser();
  if (u) {
    const r = await db.query("SELECT side, avg_price, filled_qty, extract(epoch from updated_at)::bigint AS t FROM trade_orders WHERE user_id=$1 AND symbol=$2 AND status IN ('filled','partial') AND filled_qty>0 ORDER BY updated_at DESC LIMIT 200", [u.id, symbol]).catch(() => ({ rows: [] }));
    for (const o of r.rows) out.push({ t: Number(o.t), kind: o.side === "buy" ? "buy" : "sell", label: `${o.side === "buy" ? "خرید" : "فروش"} ${Number(o.filled_qty)} @ ${Number(o.avg_price)}` });
  }
  return NextResponse.json(out.sort((a, b) => a.t - b.t), { headers: { "Cache-Control": "private, max-age=300" } });
}
