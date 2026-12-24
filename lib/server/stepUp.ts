// Adding or changing a way of signing in needs more than a live session: the password, and the second factor when it
// is on. The owner is told afterwards, in the app and (on a verified address) by email.
import { db } from "./db";
import { verifyPassword } from "./auth";
import { useBackupCode } from "./account";
import { check, enabled } from "./totp";
import { notify } from "./social";
import { sendEmail } from "./channels";

/** True when 2FA is off, or the code is a valid authenticator or backup code. */
export const secondFactor = async (userId: number, code?: string) =>
  !(await enabled(userId)) || (!!code && (code.replace(/\s/g, "").length > 8 ? await useBackupCode(userId, code) : await check(userId, code)));

/** Why this request may not change sign-in factors, or null. */
export async function stepUp(userId: number, password?: string, code?: string): Promise<string | null> {
  const hash = (await db.query("SELECT password_hash FROM users WHERE id=$1", [userId])).rows[0]?.password_hash;
  if (!password || !hash || !(await verifyPassword(password, hash))) return "رمز عبور درست نیست";
  if (!(await secondFactor(userId, code))) return "کد ورود دومرحله‌ای لازم است";
  return null;
}

export async function securityNotice(userId: number, what: string) {
  const text = `${what}. اگر کار شما نبود، همین حالا رمز عبور را عوض کنید و نشست‌های دیگر را ببندید.`;
  await notify(userId, text, "/account");
  const u = (await db.query("SELECT email FROM users WHERE id=$1 AND email_verified_at IS NOT NULL", [userId])).rows[0];
  if (u) await sendEmail(u.email, "هشدار امنیتی نماگر", `${text}\n\n— نماگر`).catch(() => false);
}
