// Forgotten passwords: a single-use link by email, or a code to the mobile number verified on the account. Nothing here
// tells the person asking whether an account exists, and a reset never gets around two-factor sign-in.
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { hashPassword, logEvent } from "./auth";
import { issueOtp, smsAvailable } from "./account";
import { configured, sendEmail } from "./channels";
import { giveBack, take } from "./http";
import { getSetting } from "./settings";
import { securityNotice } from "./stepUp";

export const RESET_MINUTES = 30;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/** The site's own address for links in emails. In production only PUBLIC_URL counts: a link built from the request's
 *  Host header would let anyone have us mail the owner a link that hands the token to another site. */
export function linkBase(requestOrigin: string, env: Partial<NodeJS.ProcessEnv> = process.env): string | null {
  const set = (env.PUBLIC_URL || "").replace(/\/+$/, ""); if (set) return set;
  return env.NODE_ENV === "production" ? null : requestOrigin;
}
/** One budget for mails that anyone can cause without signing in (MAIL_HOURLY_BUDGET, default 300). */
export const takeMail = () => take("mail:all", Number(process.env.MAIL_HOURLY_BUDGET) || 300, 3600_000);
/** Reserve one request for an address or number; counted the same whether or not it has an account. */
export function takeRecovery(target: string, mail: boolean) {
  const h = `fgt:h:${target}`, d = `fgt:d:${target}`;
  if (!take(h, 3, 3600_000)) return false;
  if (!take(d, 8, 86400_000)) { giveBack(h); return false; }
  if (mail && !takeMail()) { giveBack(h); giveBack(d); return false; }
  return true;
}

export async function mailReset(email: string, base: string) {
  const u = (await db.query("SELECT id FROM users WHERE email=lower($1) AND deleted_at IS NULL", [email])).rows[0]; if (!u) return;
  const token = randomBytes(32).toString("base64url");
  await db.query("DELETE FROM password_resets WHERE expires_at < now()");
  // earlier links keep working until one is used: otherwise anyone could keep spoiling the owner's link by asking again
  await db.query("INSERT INTO password_resets(token_hash,user_id,expires_at) VALUES($1,$2,now()+make_interval(mins => $3))", [sha(token), u.id, RESET_MINUTES]);
  // the token sits after "#": browsers never send that part, so it stays out of server logs and referrers
  const ok = await sendEmail(email, "ساخت رمز تازه در نماگر", `برای ساخت رمز تازه این پیوند را باز کنید:\n${base}/reset#${token}\n\nپیوند ${RESET_MINUTES.toLocaleString("fa-IR")} دقیقه اعتبار دارد و یک بار کار می‌کند.\nاگر شما نخواسته‌اید، این ایمیل را نادیده بگیرید؛ رمزتان عوض نشده است.\n\n— نماگر`);
  if (!ok) console.warn("password reset mail was not sent");
  await logEvent(Number(u.id), "reset-asked", null);
}
export async function textReset(phone: string) {
  const u = (await db.query("SELECT id FROM users WHERE phone=$1 AND phone_verified_at IS NOT NULL AND deleted_at IS NULL", [phone])).rows[0]; if (!u) return;
  const e = await issueOtp(phone, "reset", Number(u.id)); if (e) console.warn("password reset sms was not sent:", e);
  await logEvent(Number(u.id), "reset-asked", null);
}
/** The account a live link belongs to; the link is not used up. */
export async function resetOwner(token: string): Promise<number | null> {
  const r = await db.query("SELECT r.user_id FROM password_resets r JOIN users u ON u.id=r.user_id WHERE r.token_hash=$1 AND r.expires_at>now() AND u.deleted_at IS NULL", [sha(token)]);
  return r.rows[0] ? Number(r.rows[0].user_id) : null;
}
/** Set the new password and sign every device out. With a token, false when it was used or expired in the meantime. */
export async function finishReset(userId: number, password: string, token: string | null, at: string): Promise<boolean> {
  const hash = await hashPassword(password); let claimed = false;
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    if (token && !(await c.query("DELETE FROM password_resets WHERE token_hash=$1 AND user_id=$2 AND expires_at>now()", [sha(token), userId])).rowCount) { await c.query("ROLLBACK"); return false; }
    const u = (await c.query("SELECT email_verified_at FROM users WHERE id=$1 FOR UPDATE", [userId])).rows[0];
    claimed = !!token && !u.email_verified_at;
    await c.query("UPDATE users SET password_hash=$2, email_verified_at=CASE WHEN $3 THEN coalesce(email_verified_at, now()) ELSE email_verified_at END WHERE id=$1", [userId, hash, !!token]);
    for (const t of ["password_resets", "sessions", "trade_unlocks"]) await c.query(`DELETE FROM ${t} WHERE user_id=$1`, [userId]);
    if (claimed) {
      // nobody had proved this address before, so whoever opened the account may not be its owner: drop every other way in
      await c.query("UPDATE users SET phone=NULL, phone_verified_at=NULL WHERE id=$1", [userId]);
      await c.query("UPDATE api_keys SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL", [userId]);
      for (const t of ["phone_otps", "channel_links", "channel_codes", "push_subscriptions", "webhooks"]) await c.query(`DELETE FROM ${t} WHERE user_id=$1`, [userId]);
    }
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  await logEvent(userId, "password-reset", at, token ? "email" : "sms");
  if (claimed) await logEvent(userId, "email-verified", at);
  await securityNotice(userId, `رمز عبور حساب شما با ${token ? "پیوند ایمیل" : "کد پیامکی"} عوض شد و همه‌ی دستگاه‌ها خارج شدند`);
  return true;
}
export const textReady = async () => smsAvailable() && (await getSetting("signup")).smsLogin;
export const mailReady = (requestOrigin: string) => configured().email && linkBase(requestOrigin) != null;
