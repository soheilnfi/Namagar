// Account features: 2FA backup codes, SMS one-time codes, referral codes, discount codes, data export and deletion.
import { createHash, randomBytes, randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { db } from "./db";
import { giveBack, take } from "./http";
import { getSetting } from "./settings";
import { listScripts, getScript } from "./scripts";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const norm = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[^0-9a-z]/gi, "").toLowerCase();

// ---- 2FA backup codes: 10 single-use codes, shown once, stored hashed ----
export async function newBackupCodes(userId: number) {
  const codes = Array.from({ length: 10 }, () => { const r = randomBytes(5).toString("hex"); return `${r.slice(0, 5)}-${r.slice(5)}`; });
  const c = await db.connect();
  try {
    await c.query("BEGIN"); await c.query("DELETE FROM totp_backup_codes WHERE user_id=$1", [userId]);
    for (const k of codes) await c.query("INSERT INTO totp_backup_codes(user_id,code_hash) VALUES($1,$2)", [userId, sha(norm(k))]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  return codes;
}
export async function useBackupCode(userId: number, input: string) {
  const n = norm(input); if (n.length !== 10) return false;
  const r = await db.query("UPDATE totp_backup_codes SET used_at=now() WHERE user_id=$1 AND code_hash=$2 AND used_at IS NULL RETURNING 1", [userId, sha(n)]);
  return !!r.rowCount;
}
export async function backupLeft(userId: number) {
  return (await db.query("SELECT count(*)::int n FROM totp_backup_codes WHERE user_id=$1 AND used_at IS NULL", [userId])).rows[0].n as number;
}

// ---- SMS: Iranian mobile numbers, provider chosen by env; without one, codes go to the server log in development only ----
export function normPhone(input: string): string | null {
  const d = norm(input); const m = /^(?:0098|98|0)?(9\d{9})$/.exec(d); return m ? `98${m[1]}` : null;
}
export async function sendSms(phone: string, text: string): Promise<boolean> {
  const key = process.env.KAVENEGAR_API_KEY;
  if (key) {
    const sender = process.env.KAVENEGAR_SENDER ? `&sender=${encodeURIComponent(process.env.KAVENEGAR_SENDER)}` : "";
    const r = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(key)}/sms/send.json?receptor=0${phone.slice(2)}&message=${encodeURIComponent(text)}${sender}`, { signal: AbortSignal.timeout(10000) }).catch(() => null);
    return !!r?.ok;
  }
  if (process.env.NODE_ENV !== "production") { console.log(`[sms:dev] to ${phone}: ${text}`); return true; }
  return false;
}
/** Development only: a fixed SMS code (DEV_SMS_CODE in .env.local, e.g. 1111) that signs in with any mobile number,
 *  creating the account if needed, without sending an SMS. Never active in a production build, whatever the env says. */
export const devSmsCode = () => (process.env.NODE_ENV !== "production" && /^\d{4,6}$/.test(process.env.DEV_SMS_CODE ?? "") ? process.env.DEV_SMS_CODE! : null);
/** The account for a mobile number signing in with the development code; made on first use (verified number, unusable password). */
export async function devPhoneUser(phone: string) {
  const u = (await db.query("SELECT id, totp_enabled_at FROM users WHERE phone=$1 AND deleted_at IS NULL ORDER BY id LIMIT 1", [phone])).rows[0];
  if (u) { await db.query("UPDATE users SET phone_verified_at=coalesce(phone_verified_at, now()) WHERE id=$1", [u.id]); return u as { id: string; totp_enabled_at: Date | null }; }
  const r = await db.query("INSERT INTO users(email,display_name,password_hash,phone,phone_verified_at) VALUES($1,$2,$3,$4,now()) RETURNING id, totp_enabled_at",
    [`${phone}@phone.namagar.test`, `کاربر ${phone.slice(-4)}`, `!dev-${randomBytes(16).toString("hex")}`, phone]);
  return r.rows[0] as { id: string; totp_enabled_at: Date | null };
}
type OtpPurpose = "login" | "verify" | "reset";
export const smsAvailable = () => !!process.env.KAVENEGAR_API_KEY || process.env.NODE_ENV !== "production";
/**
 * Issue a 6-digit code (2 min). One live code per phone+purpose; resend after 60 s. Every path that sends shares the
 * same budgets: per number (hour and day) and for the whole service (SMS_HOURLY_BUDGET), since each message costs money.
 */
export async function issueOtp(phone: string, purpose: OtpPurpose, userId: number | null): Promise<string | null> {
  const budgets: [string, number, number][] = [[`otp:h:${phone}`, 5, 3600_000], [`otp:d:${phone}`, 20, 86400_000], ["otp:all", Number(process.env.SMS_HOURLY_BUDGET) || 300, 3600_000]];
  const reserved: string[] = []; const refund = () => reserved.forEach(giveBack);
  for (const [key, max, window] of budgets) {
    if (!take(key, max, window)) { refund(); return "تعداد درخواست زیاد است؛ بعداً امتحان کنید"; }
    reserved.push(key);
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // the 60 s gap is checked by the write itself, so requests sent at the same moment cannot all pass
  const r = await db.query(`INSERT INTO phone_otps(phone,purpose,code_hash,user_id,expires_at) VALUES($1,$2,$3,$4,now()+interval '2 minutes')
    ON CONFLICT (phone,purpose) DO UPDATE SET code_hash=EXCLUDED.code_hash, user_id=EXCLUDED.user_id, attempts=0, expires_at=EXCLUDED.expires_at, created_at=now()
    WHERE phone_otps.created_at < now() - interval '60 seconds' RETURNING 1`, [phone, purpose, sha(`${phone}:${code}`), userId]);
  if (!r.rowCount) { refund(); return "یک دقیقه صبر کنید و دوباره درخواست کنید"; }
  const brand = process.env.BRAND_NAME || "نماگر";
  if (!(await sendSms(phone, `کد ${{ login: "ورود", verify: "تأیید", reset: "بازیابی رمز" }[purpose]} ${brand}: ${code}\nاین کد را به کسی ندهید.`))) return "ارسال پیامک ممکن نشد";
  return null;
}
/** Check a code: at most 5 attempts, single use. Returns the stored user id (for verify) or 0 (login) on success. */
export async function checkOtp(phone: string, purpose: OtpPurpose, code: string, consume = true): Promise<number | null> {
  const r = await db.query("UPDATE phone_otps SET attempts=attempts+1 WHERE phone=$1 AND purpose=$2 AND expires_at>now() AND attempts<5 RETURNING code_hash, user_id", [phone, purpose]);
  const row = r.rows[0]; if (!row || row.code_hash !== sha(`${phone}:${norm(code)}`)) return null;
  if (consume) await db.query("DELETE FROM phone_otps WHERE phone=$1 AND purpose=$2", [phone, purpose]);
  return row.user_id ? Number(row.user_id) : 0;
}

// ---- referral ----
export async function refCode(userId: number) {
  const r = await db.query("SELECT ref_code FROM users WHERE id=$1", [userId]); if (r.rows[0]?.ref_code) return r.rows[0].ref_code as string;
  for (let i = 0; i < 5; i++) {
    const code = randomBytes(4).toString("base64url").replace(/[-_]/g, "x").slice(0, 6).toLowerCase();
    const u = await db.query("UPDATE users SET ref_code=$2 WHERE id=$1 AND ref_code IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE ref_code=$2) RETURNING ref_code", [userId, code]);
    if (u.rows[0]) return code;
  }
  throw new Error("ref code");
}
/** After a paid payment: the referrer gets free days on their current (or basic) plan, once per referee payment. */
export async function rewardReferral(c: PoolClient, paymentId: string) {
  const cfg = await getSetting("referral"); if (!cfg.enabled) return;
  const p = (await c.query("SELECT p.user_id, u.referred_by FROM payments p JOIN users u ON u.id=p.user_id WHERE p.id=$1 AND p.status='paid'", [paymentId])).rows[0];
  if (!p?.referred_by) return;
  if (cfg.firstPaymentOnly) { const n = (await c.query("SELECT count(*)::int n FROM referral_rewards WHERE referee_id=$1", [p.user_id])).rows[0].n; if (n) return; }
  const ins = await c.query("INSERT INTO referral_rewards(referrer_id,referee_id,payment_id,days) VALUES($1,$2,$3,$4) ON CONFLICT (payment_id) DO NOTHING RETURNING 1", [p.referred_by, p.user_id, paymentId, cfg.rewardDays]);
  if (!ins.rowCount) return;
  await c.query(`INSERT INTO subscriptions(user_id,plan,expires_at) VALUES($1,$3,now() + make_interval(days => $2))
    ON CONFLICT (user_id) DO UPDATE SET expires_at = GREATEST(subscriptions.expires_at, now()) + make_interval(days => $2), updated_at=now()`, [p.referred_by, cfg.rewardDays, cfg.rewardPlan]);
}

// ---- discount codes ----
export type Discount = { code: string; percent: number };
export async function checkDiscount(raw: string, userId: number, plan: string, months: number): Promise<Discount | string> {
  const code = raw.trim().toUpperCase(); if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return "کد تخفیف نامعتبر است";
  const d = (await db.query("SELECT * FROM discount_codes WHERE code=$1", [code])).rows[0];
  if (!d || !d.active) return "کد تخفیف نامعتبر است";
  if (d.starts_at && new Date(d.starts_at) > new Date()) return "این کد هنوز فعال نشده";
  if (d.expires_at && new Date(d.expires_at) < new Date()) return "مهلت این کد تمام شده";
  if (d.max_uses != null && d.used >= d.max_uses) return "ظرفیت این کد پر شده";
  if (d.plans && !d.plans.includes(plan)) return "این کد برای این طرح نیست";
  if (months < d.min_months) return `این کد برای دوره‌ی حداقل ${d.min_months} ماهه است`;
  const mine = (await db.query("SELECT count(*)::int n FROM payments WHERE user_id=$1 AND discount_code=$2 AND status='paid'", [userId, code])).rows[0].n;
  if (mine >= d.per_user) return "این کد را قبلاً استفاده کرده‌اید";
  return { code, percent: d.percent };
}

// ---- data export (everything the user created; no secrets) ----
export async function exportData(userId: number) {
  const q = async (sql: string) => (await db.query(sql, [userId]).catch(() => ({ rows: [] }))).rows;
  return {
    exportedAt: new Date().toISOString(),
    profile: (await q("SELECT id,email,display_name,handle,bio,phone,prefs,created_at FROM users WHERE id=$1"))[0],
    subscription: (await q("SELECT plan,expires_at FROM subscriptions WHERE user_id=$1"))[0] ?? null,
    payments: await q("SELECT id,plan,months,amount_rial,status,ref_id,discount_code,created_at,paid_at FROM payments WHERE user_id=$1 ORDER BY created_at"),
    watchlists: await q("SELECT name,items,created_at FROM watchlists WHERE user_id=$1"),
    chartLayouts: await q("SELECT symbol,data,updated_at FROM chart_layouts WHERE user_id=$1"),
    chartTemplates: await q("SELECT name,data FROM chart_templates WHERE user_id=$1"),
    alerts: await q("SELECT * FROM alerts WHERE user_id=$1"),
    portfolios: await q("SELECT p.id,p.name,p.created_at,(SELECT json_agg(t) FROM portfolio_tx t WHERE t.portfolio_id=p.id) AS transactions FROM portfolios p WHERE p.user_id=$1"),
    screeners: await q("SELECT * FROM saved_screeners WHERE user_id=$1"),
    scripts: await Promise.all(((await listScripts(userId).catch(() => [])) as { id: string }[]).map((x) => getScript(userId, x.id).catch(() => null))),
    ideas: await q("SELECT * FROM ideas WHERE user_id=$1"),
    comments: await q("SELECT * FROM comments WHERE user_id=$1"),
    tradeOrders: await q("SELECT symbol,side,type,qty,price,status,filled_qty,avg_price,fee,origin,created_at FROM trade_orders WHERE user_id=$1 ORDER BY created_at"),
    replaySessions: await q("SELECT symbol,tf,trades,pnl_pct,created_at FROM replay_sessions WHERE user_id=$1"),
    securityLog: await q("SELECT kind,ip,detail,created_at FROM account_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 500"),
  };
}

/**
 * Delete an account: personal data and private content are removed; payment records stay (accounting law) but are
 * detached from any identifying detail; public posts are kept under "deleted user" so threads stay readable.
 */
export async function deleteAccount(userId: number) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    for (const t of ["sessions", "watchlist_items", "watchlists", "chart_layouts", "chart_templates", "chart_multi", "replay_sessions", "alerts", "push_subscriptions", "totp_backup_codes", "trade_connections", "trade_unlocks", "api_keys", "org_members", "phone_otps", "password_resets"]) {
      await c.query("SAVEPOINT s"); try { await c.query(`DELETE FROM ${t} WHERE user_id=$1`, [userId]); await c.query("RELEASE SAVEPOINT s"); } catch { await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    await c.query("SAVEPOINT s"); try { await c.query("DELETE FROM portfolios WHERE user_id=$1", [userId]); await c.query("RELEASE SAVEPOINT s"); } catch { await c.query("ROLLBACK TO SAVEPOINT s"); }
    await c.query(`UPDATE users SET email='deleted-' || id || '@invalid', display_name='کاربر حذف‌شده', password_hash='!', handle=NULL, bio='', phone=NULL, phone_verified_at=NULL,
      totp_secret=NULL, totp_enabled_at=NULL, ref_code=NULL, prefs='{}'::jsonb, deleted_at=now() WHERE id=$1`, [userId]);
    await c.query("UPDATE payments SET card_pan=NULL WHERE user_id=$1", [userId]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}
