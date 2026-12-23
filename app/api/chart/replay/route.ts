import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";

// Replay practice results. P&L is recomputed here from the submitted fills; this is a training log, not an account.
const Trade = z.object({ side: z.enum(["long", "short"]), t: z.number(), price: z.number().positive(), exitT: z.number(), exitPrice: z.number().positive() });
const Body = z.object({ symbol: z.string().max(60), tf: z.string().max(4), startT: z.number(), trades: z.array(Trade).max(500) });
const pnl = (ts: z.infer<typeof Trade>[]) => ts.reduce((acc, x) => acc * (1 + (x.side === "long" ? x.exitPrice / x.price - 1 : x.price / x.exitPrice - 1)), 1) - 1;
export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const r = await db.query("SELECT id, symbol, tf, start_t, jsonb_array_length(trades) n, pnl_pct, created_at FROM replay_sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [u.id]);
  return NextResponse.json(r.rows.map((x) => ({ ...x, id: Number(x.id), pnl_pct: Number(x.pnl_pct) })));
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success || !p.data.trades.length) return bad("درخواست نامعتبر است");
  const v = pnl(p.data.trades) * 100;
  await db.query("INSERT INTO replay_sessions(user_id,symbol,tf,start_t,trades,pnl_pct) VALUES($1,$2,$3,$4,$5,$6)", [u.id, p.data.symbol.toUpperCase(), p.data.tf, Math.floor(p.data.startT), JSON.stringify(p.data.trades), v]);
  return NextResponse.json({ ok: true, pnlPct: v });
}
