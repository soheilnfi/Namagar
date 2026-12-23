// Server-side preview for run-only scripts: returns plotted values and signals, never the code.
import { NextRequest, NextResponse } from "next/server";
import { bad, limited, ip } from "@/lib/server/http";
import { member } from "@/lib/server/social";
import { canRun, runCode } from "@/lib/server/listings";
import { compile, run, LIMITS } from "@/lib/script/lang";
import { getSeries } from "@/lib/market/registry";
import { findInstrument } from "@/lib/market/instruments";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0; const m = await member();
  if (limited(`lrun:${m?.id ?? ip(req)}`, 20, 60_000)) return bad("درخواست زیاد است", 429);
  // anyone may preview a free listing; paid ones need access
  if (!(m ? await canRun(id, m.id) : true)) return bad("دسترسی ندارید", 403);
  const q = req.nextUrl.searchParams; const inst = findInstrument(q.get("symbol") || "BTCUSDT"); const tf = (q.get("tf") || "1D") as Timeframe;
  if (!inst || !TIMEFRAMES.includes(tf)) return bad("درخواست نامعتبر است");
  const code = await runCode(id); if (!code) return bad("پیدا نشد", 404);
  try {
    const prog = compile(code); const s = await getSeries(inst.symbol, tf, 500);
    const others: Record<string, typeof s.candles> = {};
    for (const x of prog.securities.slice(0, LIMITS.others)) others[x] = (await getSeries(x, tf, 500).catch(() => getSeries(x, "1D", 500))).candles;
    const inputs: Record<string, number | boolean> = {};
    for (const [k, v] of q.entries()) if (k.startsWith("in.")) inputs[k.slice(3)] = v === "true" ? true : v === "false" ? false : Number(v);
    const r = run(prog, s.candles, { inputs, maxSteps: 5_000_000, others });
    return NextResponse.json({ candles: s.candles, plots: r.plots, hlines: r.hlines, signals: r.signals, inputs: r.inputs });
  } catch (e) { return bad(`اجرای اسکریپت ناموفق بود: ${(e as Error).message.slice(0, 120)}`, 422); }
}
