// Time-based one-time codes (RFC 6238, SHA-1, 6 digits, 30 s), compatible with common authenticator apps.
import { createHmac, randomBytes } from "node:crypto";
import { db } from "./db";
import { seal, open } from "./crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32(buf: Buffer) { let bits = 0, v = 0, out = ""; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += B32[(v << (5 - bits)) & 31]; return out; }
export function unbase32(s: string) { let bits = 0, v = 0; const out: number[] = []; for (const ch of s.replace(/=+$/, "").toUpperCase()) { const i = B32.indexOf(ch); if (i < 0) continue; v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); }
export function code(secret: Buffer, step: number) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", secret).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}
/** Returns the matching time step (±1 for clock drift) or null. */
export function verify(secret: Buffer, input: string, now = Date.now()) {
  const c = input.replace(/\s/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))); if (!/^\d{6}$/.test(c)) return null;
  const s = Math.floor(now / 30000); for (const d of [0, -1, 1]) if (code(secret, s + d) === c) return s + d; return null;
}

export async function startEnroll(userId: number, email: string) {
  const secret = randomBytes(20); const b32 = base32(secret);
  await db.query("UPDATE users SET totp_secret=$2 WHERE id=$1 AND totp_enabled_at IS NULL", [userId, seal({ s: b32 }, `totp:${userId}`)]);
  return { secret: b32, uri: `otpauth://totp/${encodeURIComponent(`Namagar:${email}`)}?secret=${b32}&issuer=Namagar&digits=6&period=30` };
}
export async function enabled(userId: number) { return !!(await db.query("SELECT 1 FROM users WHERE id=$1 AND totp_enabled_at IS NOT NULL", [userId])).rowCount; }
/** Check a code for this user; each code is accepted once (replay guard). */
export async function check(userId: number, input: string, enrolling = false): Promise<boolean> {
  const r = (await db.query("SELECT totp_secret,totp_enabled_at,totp_last_step FROM users WHERE id=$1", [userId])).rows[0];
  if (!r?.totp_secret || (!enrolling && !r.totp_enabled_at)) return false;
  const step = verify(unbase32(open<{ s: string }>(r.totp_secret, `totp:${userId}`).s), input); if (step == null) return false;
  const ok = await db.query("UPDATE users SET totp_last_step=$2 WHERE id=$1 AND (totp_last_step IS NULL OR totp_last_step < $2)", [userId, step]);
  return !!ok.rowCount;
}
