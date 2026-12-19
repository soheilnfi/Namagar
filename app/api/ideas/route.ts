import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin, limited, ip } from "@/lib/server/http";
import { member, postBlock, autoReport, notify, modLog } from "@/lib/server/social";
import { listIdeas, type Feed } from "@/lib/server/ideas";
import { scan } from "@/lib/social/moderation";
import { levelsError } from "@/lib/social/outcome";
import { findInstrument, tseCode } from "@/lib/market/instruments";
import { getSeries } from "@/lib/market/registry";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";
import { watch } from "@/lib/tse/server";

export async function GET(req: NextRequest) {
  if (limited(`ideas:${ip(req)}`, 120, 60_000)) return bad("too many requests", 429);
  const q = req.nextUrl.searchParams; const m = await member();
  const feed = (["latest", "popular", "following", "saved"].includes(q.get("feed") || "") ? q.get("feed") : "latest") as Feed;
  if ((feed === "following" || feed === "saved") && !m) return NextResponse.json([]);
  const user = q.get("user") ? Number(q.get("user")) : undefined;
  return NextResponse.json(await listIdeas({ feed, viewer: m?.id, symbol: q.get("symbol")?.toUpperCase() || undefined, market: q.get("market") || undefined, user, status: q.get("status") || undefined, before: Number(q.get("before")) || undefined }));
}

const Drawing = z.object({ id: z.string().max(40), tool: z.enum(["trend", "ray", "hline", "vline", "rect", "fib"]), a: z.object({ t: z.number(), p: z.number() }), b: z.object({ t: z.number(), p: z.number() }) });
const Body = z.object({
  symbol: z.string().max(30), tf: z.enum(TIMEFRAMES as unknown as [Timeframe, ...Timeframe[]]),
  direction: z.enum(["long", "short", "neutral"]),
  title: z.string().trim().min(5).max(120), body: z.string().trim().min(30).max(8000),
  target: z.number().positive().nullable(), stop: z.number().positive().nullable(),
  horizonDays: z.number().int().min(1).max(365),
  chart: z.object({
    type: z.enum(["candles", "bars", "line", "area", "heikin", "columns"]).default("candles"),
    overlays: z.array(z.object({ id: z.string().max(40), kind: z.enum(["sma", "ema", "bb"]), period: z.number().int().min(1).max(500), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) })).max(8).default([]),
    studies: z.array(z.object({ id: z.string().max(40), kind: z.enum(["rsi", "macd"]) })).max(3).default([]),
    drawings: z.array(Drawing).max(60).default([]),
  }),
});

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("برای انتشار تحلیل وارد شوید", 401);
  const block = await postBlock(m, "idea"); if (block) return bad(block, 403);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر: " + p.error.issues[0]?.path.join(".") );
  const b = p.data;
  const inst = findInstrument(b.symbol); if (!inst) return bad("نماد پیدا نشد");
  if (inst.timeframes && !inst.timeframes.includes(b.tf)) return bad("این تایم‌فریم برای نماد در دسترس نیست");
  const v = scan(`${b.title}\n${b.body}`); if (v.action === "block") return bad(v.message!, 422);
  // entry is the server's price now, so nobody can back-date an idea
  const s = await getSeries(inst.symbol, b.tf, 120).catch(() => null); if (!s?.candles.length) return bad("قیمت فعلی نماد در دسترس نیست", 502);
  const entry = s.candles[s.candles.length - 1].c;
  const lv = levelsError(b.direction, entry, b.target, b.stop); if (lv) return bad(`${lv} (قیمت فعلی ${entry})`);
  let name = inst.nameFa; const code = tseCode(inst.symbol);
  if (code) { const row = await watch().then((w) => w.byCode.get(code)).catch(() => undefined); if (row) name = row.symbol; }
  const thumb = s.candles.slice(-60).map((c) => c.c);
  const r = await db.query(`INSERT INTO ideas(user_id,symbol,symbol_name,tf,direction,title,body,entry,target,stop,horizon_at,chart,hidden)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now() + make_interval(days => $11),$12,$13) RETURNING id`,
    [m.id, inst.symbol, name, b.tf, b.direction, b.title, b.body, entry, b.target, b.stop, b.horizonDays, { ...b.chart, thumb }, false]);
  const id = Number(r.rows[0].id);
  await db.query("INSERT INTO idea_revisions(idea_id,n,title,body) VALUES($1,0,$2,$3)", [id, b.title, b.body]);
  if (v.action === "review") await autoReport("idea", id, v.flags.includes("advice") ? "advice" : "spam", `فیلتر خودکار: ${v.flags.join(", ")}`, v.flags.includes("advice") ? 3 : 2);
  // coordinated promotion: several fresh accounts pushing the same stock within a day
  if (code) {
    const n = Number((await db.query(`SELECT count(DISTINCT i.user_id) FROM ideas i JOIN users u ON u.id=i.user_id
      WHERE i.symbol=$1 AND i.created_at > now() - interval '1 day' AND u.created_at > now() - interval '30 days' AND i.direction='long'`, [inst.symbol])).rows[0].count);
    if (n >= 3) { await autoReport("idea", id, "manipulation", `${n} حساب تازه در ۲۴ ساعت برای ${name} تحلیل صعودی گذاشته‌اند`, 5); await modLog(null, "flag-coordinated", "idea", id, name); }
  }
  const followers = (await db.query("SELECT follower_id FROM follows WHERE kind='user' AND target=$1 LIMIT 500", [String(m.id)])).rows;
  for (const f of followers) await notify(Number(f.follower_id), `${m.displayName} تحلیل تازه‌ای منتشر کرد: ${b.title}`, `/ideas/${id}`);
  return NextResponse.json({ id });
}
