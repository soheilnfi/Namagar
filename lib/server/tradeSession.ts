// A trading session is opened separately from login, with a fresh two-step code, lasts 15 minutes and is
// tied to the IP that opened it. Everything that changes money or credentials needs it.
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";

export const TRADE_COOKIE = "ng_trade"; const TTL_MIN = 15;
const h = (t: string) => createHash("sha256").update(t).digest("hex");
export async function openTradeSession(userId: number, ip: string) {
  const token = randomBytes(32).toString("base64url");
  await db.query("DELETE FROM trade_unlocks WHERE user_id=$1 OR expires_at<now()", [userId]);
  await db.query(`INSERT INTO trade_unlocks(token_hash,user_id,ip,expires_at) VALUES($1,$2,$3,now()+interval '${TTL_MIN} minutes')`, [h(token), userId, ip]);
  (await cookies()).set(TRADE_COOKIE, token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TTL_MIN * 60 });
}
export async function tradeSession(userId: number, ip: string): Promise<{ expiresAt: string } | null> {
  const t = (await cookies()).get(TRADE_COOKIE)?.value; if (!t) return null;
  const r = (await db.query("SELECT expires_at, ip FROM trade_unlocks WHERE token_hash=$1 AND user_id=$2 AND expires_at>now()", [h(t), userId])).rows[0];
  return r && r.ip === ip ? { expiresAt: new Date(r.expires_at).toISOString() } : null;
}
export async function closeTradeSession(userId: number) {
  await db.query("DELETE FROM trade_unlocks WHERE user_id=$1", [userId]); (await cookies()).delete(TRADE_COOKIE);
}
