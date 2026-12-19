import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { valuation } from "@/lib/server/paper";

// Contests: everyone starts with the same virtual cash; ranking by return. Only the display name the
// user chose is shown, and only for people who joined.
const board = new Map<number, { at: number; rows: { rank: number; name: string; returnPct: number; me: boolean; accountId: number }[] }>();
export async function GET(req: NextRequest) {
  const u = await currentUser();
  const list = (await db.query("SELECT c.id,c.title,c.currency,c.initial::float8 AS initial,c.starts_at,c.ends_at,(SELECT count(*)::int FROM paper_accounts a WHERE a.contest_id=c.id) AS players FROM contests c WHERE c.ends_at > now() - interval '60 days' ORDER BY c.starts_at DESC")).rows;
  const joined = u ? (await db.query("SELECT contest_id FROM paper_accounts WHERE user_id=$1 AND contest_id IS NOT NULL", [u.id])).rows.map((r) => Number(r.contest_id)) : [];
  const id = Number(req.nextUrl.searchParams.get("id") || 0);
  let leaderboard = null;
  if (id) {
    let b = board.get(id);
    if (!b || Date.now() - b.at > 60_000) {
      const accs = (await db.query("SELECT a.id,a.user_id,u.display_name FROM paper_accounts a JOIN users u ON u.id=a.user_id WHERE a.contest_id=$1 LIMIT 500", [id])).rows;
      const vals = await Promise.all(accs.map(async (a) => ({ accountId: Number(a.id), userId: Number(a.user_id), name: a.display_name as string, returnPct: (await valuation(Number(a.id)))?.returnPct ?? 0 })));
      vals.sort((x, y) => y.returnPct - x.returnPct);
      b = { at: Date.now(), rows: vals.map((v, i) => ({ rank: i + 1, name: v.name, returnPct: v.returnPct, me: false, accountId: v.accountId, userId: v.userId })) as never };
      board.set(id, b);
    }
    const rows = b.rows as unknown as { rank: number; name: string; returnPct: number; accountId: number; userId: number }[];
    leaderboard = rows.slice(0, 100).map((r) => ({ rank: r.rank, name: r.name, returnPct: r.returnPct, me: r.userId === u?.id }));
    const mine = rows.find((r) => r.userId === u?.id); if (mine && mine.rank > 100) leaderboard.push({ rank: mine.rank, name: mine.name, returnPct: mine.returnPct, me: true });
  }
  return NextResponse.json({ contests: list.map((c) => ({ ...c, joined: joined.includes(Number(c.id)) })), leaderboard });
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("وارد شوید", 401);
  const p = z.object({ contestId: z.number().int() }).safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const c = (await db.query("SELECT * FROM contests WHERE id=$1 AND ends_at > now()", [p.data.contestId])).rows[0]; if (!c) return bad("مسابقه پیدا نشد یا تمام شده");
  const r = await db.query("INSERT INTO paper_accounts(user_id,name,currency,initial,cash,contest_id) VALUES($1,$2,$3,$4,$4,$5) ON CONFLICT (user_id,contest_id) DO NOTHING RETURNING id",
    [u.id, c.title, c.currency, c.initial, c.id]);
  return r.rows[0] ? NextResponse.json({ id: Number(r.rows[0].id) }) : bad("قبلاً در این مسابقه شرکت کرده‌اید");
}
