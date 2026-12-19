import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { bad } from "@/lib/server/http";
import { member } from "@/lib/server/social";
import { stats } from "@/lib/server/ideas";
import { open } from "@/lib/server/crypto";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params; if (!/^[a-zA-Z0-9_]{3,20}$/.test(handle)) return bad("پیدا نشد", 404);
  const u = (await db.query("SELECT id,handle,display_name,bio,verified,role,created_at,banned_at FROM users WHERE lower(handle)=lower($1)", [handle])).rows[0];
  if (!u || u.banned_at) return bad("پیدا نشد", 404);
  const m = await member();
  const following = m ? !!(await db.query("SELECT 1 FROM follows WHERE follower_id=$1 AND kind='user' AND target=$2", [m.id, String(u.id)])).rowCount : false;
  const blocked = m ? !!(await db.query("SELECT 1 FROM blocks WHERE user_id=$1 AND blocked_id=$2", [m.id, u.id])).rowCount : false;
  // portfolios the owner chose to show on the profile (percentages only; the name is decrypted for display)
  const pf = (await db.query("SELECT id, name_enc, share_token FROM portfolios WHERE user_id=$1 AND share_profile AND share_token IS NOT NULL ORDER BY created_at", [u.id])).rows
    .map((x) => ({ token: x.share_token as string, name: open<{ name: string }>(x.name_enc, `p:${x.id}`).name }));
  const listings = (await db.query("SELECT id,name,mode,installs,likes FROM listings WHERE user_id=$1 AND NOT hidden ORDER BY installs DESC LIMIT 20", [u.id])).rows;
  return NextResponse.json({ id: Number(u.id), handle: u.handle, name: u.display_name, bio: u.bio, verified: u.verified, staff: u.role !== "user", since: u.created_at, stats: await stats(Number(u.id)), portfolios: pf, following, blocked, me: m?.id === Number(u.id), listings });
}
