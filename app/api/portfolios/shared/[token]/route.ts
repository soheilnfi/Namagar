// Public, percentage-only view of a portfolio the owner chose to share (spec §11): weights and returns, never amounts.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { bad, ip, limited } from "@/lib/server/http";
import { getTxs } from "@/lib/portfolio/server";
import { open } from "@/lib/server/crypto";
import { publicView } from "@/lib/portfolio/public";

export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  if (limited(`psh:${ip(req)}`, 60, 60_000)) return bad("درخواست زیاد است", 429);
  const token = (await ctx.params).token; if (!/^[\w-]{12,24}$/.test(token)) return bad("not found", 404);
  const r = (await db.query("SELECT p.id, p.name_enc, u.display_name, u.handle FROM portfolios p JOIN users u ON u.id=p.user_id WHERE p.share_token=$1 AND u.deleted_at IS NULL", [token])).rows[0];
  if (!r) return bad("این پرتفوی پیدا نشد یا دیگر به اشتراک گذاشته نمی‌شود", 404);
  const view = await publicView(await getTxs(r.id));
  return NextResponse.json({ name: open<{ name: string }>(r.name_enc, `p:${r.id}`).name, author: r.display_name, handle: r.handle, ...view }, { headers: { "Cache-Control": "private, max-age=60" } });
}
