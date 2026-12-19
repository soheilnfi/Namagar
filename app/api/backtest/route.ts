import { canRun, runCode } from "@/lib/server/listings";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { seal } from "@/lib/server/crypto";
import { userPlan } from "@/lib/billing/server";
import { findInstrument, ruleMarket } from "@/lib/market/instruments";
import { TIMEFRAMES } from "@/lib/market/types";
import { compile, ScriptError, LIMITS } from "@/lib/script/lang";

// Enqueue only. The job runs in scripts/backtest-worker (separate process, worker thread with memory
// and time caps), so a heavy backtest never slows charts or alerts.
const Grid = z.object({ title: z.string().max(80), from: z.number().finite(), to: z.number().finite(), step: z.number().positive().finite() });
const Body = z.object({
  code: z.string().min(1).max(LIMITS.source).optional(), listingId: z.number().int().optional(), symbol: z.string().max(30), tf: z.enum(TIMEFRAMES as [string, ...string[]]), bars: z.number().int().min(100).max(LIMITS.bars),
  inputs: z.record(z.string().max(80), z.union([z.number().finite(), z.boolean()])).default({}),
  capital: z.number().positive().max(1e15), size: z.number().min(0.01).max(1),
  market: z.enum(["tse", "crypto", "irt"]).optional(),
  rules: z.object({ buyFee: z.number().min(0).max(0.05), sellFee: z.number().min(0).max(0.05), slippage: z.number().min(0).max(0.05), short: z.boolean(), leverage: z.number().min(1).max(10),
    priceLimit: z.number().min(0).max(0.5), settlement: z.number().int().min(0).max(5), volumeCap: z.number().min(0).max(1), fundingPerDay: z.number().min(-0.01).max(0.01) }).partial().optional(),
  riskFree: z.number().min(0).max(1).optional(),
  mode: z.enum(["single", "optimize", "walkforward", "portfolio"]).default("single"),
  grid: z.array(Grid).max(4).optional(), metric: z.enum(["sharpe", "totalReturn", "profitFactor", "maxDrawdown", "sortino"]).optional(),
  oosFraction: z.number().min(0).max(0.5).optional(), folds: z.number().int().min(2).max(8).optional(), monteCarlo: z.boolean().optional(),
  symbols: z.array(z.string().max(30)).max(10).optional(), rebalance: z.number().int().min(0).max(500).optional(),
});
const marketOf = ruleMarket;

export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json([]);
  const r = await db.query("SELECT id,status,error,created_at,finished_at FROM backtest_jobs WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20", [u.id]);
  return NextResponse.json(r.rows);
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("برای بک‌تست وارد شوید", 401);
  if (limited(`bt:${u.id}`, 10, 60_000)) return bad("درخواست زیاد است؛ کمی صبر کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const b = p.data; const inst = findInstrument(b.symbol); if (!inst) return bad("نماد ناشناخته");
  // a run-only marketplace script: the code is loaded here and only travels inside the sealed job
  if (b.listingId) { if (!(await canRun(b.listingId, u.id))) return bad("دسترسی به این اسکریپت ندارید", 403); b.code = (await runCode(b.listingId)) ?? undefined; }
  if (!b.code) return bad("کد اسکریپت خالی است");
  if (inst.timeframes && !inst.timeframes.includes(b.tf as never)) return bad("این تایم‌فریم برای این نماد نیست");
  try { compile(b.code!); } catch (e) { if (e instanceof ScriptError) return bad(`${e.where}: ${e.message}`); throw e; }
  const { limits } = await userPlan(u.id);
  if (b.bars > limits.backtestBars) return bad(`اشتراک شما بک‌تست تا ${limits.backtestBars.toLocaleString("fa-IR")} کندل دارد`, 402);
  if ((b.mode === "optimize" || b.mode === "walkforward") && !limits.optimizeCombos) return bad("بهینه‌سازی در اشتراک پایه و بالاتر است", 402);
  if (b.mode === "walkforward" && !limits.walkForward) return bad("آزمون پیش‌رونده در اشتراک حرفه‌ای و بالاتر است", 402);
  if (b.mode === "portfolio") {
    if (!b.symbols || b.symbols.length < 2) return bad("برای پرتفوی حداقل دو نماد لازم است");
    const ms = new Set(b.symbols.map(marketOf)); if (ms.has(null)) return bad("نماد ناشناخته در پرتفوی"); if (ms.size > 1) return bad("نمادهای پرتفوی باید از یک بازار باشند");
  }
  const market = b.market ?? marketOf(b.symbol)!;
  const q = await db.query(
    `SELECT count(*) FILTER (WHERE status IN ('queued','running'))::int AS pending, count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS today FROM backtest_jobs WHERE user_id=$1`, [u.id]);
  if (q.rows[0].pending >= 2) return bad("دو بک‌تست در صف دارید؛ صبر کنید تا تمام شوند", 429);
  if (q.rows[0].today >= limits.backtestsPerDay) return bad(`سقف روزانه‌ی بک‌تست در اشتراک شما ${limits.backtestsPerDay} است`, 402);
  const id = randomUUID();
  const payload = { ...b, symbol: inst.symbol, market, limits: { maxCombos: limits.optimizeCombos, maxSteps: LIMITS.steps } };
  await db.query("INSERT INTO backtest_jobs(id,user_id,payload) VALUES($1,$2,$3)", [id, u.id, seal(payload, `bt:${id}`)]);
  return NextResponse.json({ id });
}
