// Full export of a portfolio's transactions (CSV for Excel). Asks for the password again (spec §11).
import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser, verifyPassword, logEvent } from "@/lib/server/auth";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { owned, getTxs } from "@/lib/portfolio/server";
import { csvCell } from "@/lib/portfolio/calc";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`pexp:${u.id}`, 5, 900_000)) return bad("تلاش زیاد؛ بعداً امتحان کنید", 429);
  const id = (await ctx.params).id; if (!(await owned(u.id, id))) return bad("not found", 404);
  const p = z.object({ password: z.string().min(1).max(200) }).safeParse(await req.json().catch(() => null)); if (!p.success) return bad("رمز لازم است");
  const row = (await db.query("SELECT password_hash FROM users WHERE id=$1", [u.id])).rows[0];
  if (!row || !(await verifyPassword(p.data.password, row.password_hash))) return bad("رمز نادرست است", 401);
  await logEvent(u.id, "portfolio_export", ip(req)).catch(() => 0);
  const txs = (await getTxs(id)).sort((a, b) => a.at - b.at);
  const head = ["date", "symbol", "side", "qty", "price", "fee", "tax", "strategy", "tags", "note", "reason"];
  const lines = txs.map((t) => [new Date(t.at * 1000).toISOString().slice(0, 10), t.symbol, t.side, t.qty, t.price, t.fee, t.tax ?? 0, t.strategy ?? "", (t.tags ?? []).join(" "), t.note ?? "", t.reason ?? ""].map(csvCell).join(","));
  return new Response("﻿" + [head.join(","), ...lines].join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="portfolio.csv"`, "Cache-Control": "no-store" } });
}
