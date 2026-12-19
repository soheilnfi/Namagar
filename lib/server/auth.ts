import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { db } from "./db";

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
export const SESSION_COOKIE = "ng_session";
const SESSION_DAYS = 30;

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [alg, s, k] = stored.split("$");
  if (alg !== "scrypt" || !s || !k) return false;
  const want = Buffer.from(k, "base64");
  const got = await scrypt(pw, Buffer.from(s, "base64"), want.length);
  return timingSafeEqual(got, want);
}
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createSession(userId: number, how = "password") {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  const h = await headers(); const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || "local"; const ua = (h.get("user-agent") ?? "").slice(0, 300);
  await db.query("INSERT INTO sessions(token_hash,user_id,expires_at,ip,user_agent) VALUES($1,$2,$3,$4,$5)", [sha(token), userId, expires, ip, ua]);
  await logEvent(userId, "login", ip, how);
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires });
}
export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) await db.query("DELETE FROM sessions WHERE token_hash=$1", [sha(t)]);
  jar.delete(SESSION_COOKIE);
}
export async function logEvent(userId: number, kind: string, ip: string | null, detail?: string) {
  await db.query("INSERT INTO account_events(user_id,kind,ip,detail) VALUES($1,$2,$3,$4)", [userId, kind, ip, detail ?? null]).catch(() => {});
}
/** Hash of the current session token (to mark "this device" in the session list). */
export async function currentTokenHash() { const t = (await cookies()).get(SESSION_COOKIE)?.value; return t ? sha(t) : null; }
export type SessionUser = { id: number; email: string; displayName: string };
export async function currentUser(): Promise<SessionUser | null> {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!t || !process.env.DATABASE_URL) return null;
  try {
    const r = await db.query(
      "SELECT u.id,u.email,u.display_name,(s.last_seen < now() - interval '5 minutes') AS stale FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.deleted_at IS NULL", [sha(t)]);
    const u = r.rows[0];
    if (u?.stale) db.query("UPDATE sessions SET last_seen=now() WHERE token_hash=$1", [sha(t)]).catch(() => {});
    return u ? { id: Number(u.id), email: u.email, displayName: u.display_name } : null;
  } catch { return null; }
}
