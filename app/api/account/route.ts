import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser, currentTokenHash, destroySession, hashPassword, logEvent, verifyPassword } from "@/lib/server/auth";
import { check, enabled } from "@/lib/server/totp";
import { secondFactor, securityNotice, stepUp } from "@/lib/server/stepUp";
import { configured, startVerify } from "@/lib/server/channels";
import { nameError } from "@/lib/social/moderation";
import { bad, ip, limited, sameOrigin, take } from "@/lib/server/http";
import { needsProof, PROOF_FIRST } from "@/lib/server/proof";
import { backupLeft, checkOtp, deleteAccount, issueOtp, newBackupCodes, normPhone, refCode, smsAvailable } from "@/lib/server/account";
import { TradeCallError, tradeCall, tradeConfigured } from "@/lib/trade/client";
import { userPlan } from "@/lib/billing/server";
import { getSetting } from "@/lib/server/settings";
import { notify } from "@/lib/server/social";

export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const me = await currentTokenHash();
  const [row, sessions, events, rewards, invited, org, plan] = await Promise.all([
    db.query("SELECT phone, phone_verified_at, email_verified_at, created_at FROM users WHERE id=$1", [u.id]).then((r) => r.rows[0]),
    db.query("SELECT id, ip, user_agent, created_at, last_seen, token_hash=$2 AS current FROM sessions WHERE user_id=$1 AND expires_at>now() ORDER BY last_seen DESC", [u.id, me]).then((r) => r.rows.map((x) => ({ ...x, id: Number(x.id) }))),
    db.query("SELECT kind, ip, detail, created_at FROM account_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30", [u.id]).then((r) => r.rows),
    db.query("SELECT count(*)::int n, coalesce(sum(days),0)::int days FROM referral_rewards WHERE referrer_id=$1", [u.id]).then((r) => r.rows[0]),
    db.query("SELECT count(*)::int n FROM users WHERE referred_by=$1", [u.id]).then((r) => r.rows[0].n),
    db.query(`SELECT o.id, o.name, o.seats, o.plan, o.expires_at, o.owner_id=$1 AS owner, m.role FROM org_members m JOIN orgs o ON o.id=m.org_id WHERE m.user_id=$1 AND m.accepted_at IS NOT NULL LIMIT 1`, [u.id]).then((r) => r.rows[0] ?? null),
    userPlan(u.id),
  ]);
  const members = org ? (await db.query("SELECT email, role, accepted_at FROM org_members WHERE org_id=$1 ORDER BY created_at", [org.id])).rows : [];
  // an invitation is matched by address, so it is shown only to an account that has proved the address is its own
  const invites = !row.email_verified_at ? [] : (await db.query("SELECT o.id, o.name FROM org_members m JOIN orgs o ON o.id=m.org_id WHERE lower(m.email)=lower($1) AND m.accepted_at IS NULL", [u.email])).rows;
  const ref = await getSetting("referral");
  return NextResponse.json({
    email: u.email, emailVerified: !!row.email_verified_at, emailAvailable: configured().email, displayName: u.displayName, createdAt: row.created_at, plan,
    phone: row.phone_verified_at ? row.phone : null, smsAvailable: smsAvailable(),
    totp: await enabled(u.id), backupLeft: await backupLeft(u.id),
    sessions, events,
    referral: ref.enabled ? { code: await refCode(u.id), invited, rewarded: rewards.n, days: rewards.days, rewardDays: ref.rewardDays } : null,
    org: org ? { ...org, id: Number(org.id), members } : null, invites: invites.map((x) => ({ ...x, id: Number(x.id) })),
  });
}

const A = z.discriminatedUnion("act", [
  z.object({ act: z.literal("password"), current: z.string().max(200), next: z.string().min(8).max(200), removePhone: z.boolean().optional() }),
  z.object({ act: z.literal("emailChange"), email: z.string().trim().email().max(200), password: z.string().max(200), code2: z.string().max(16).optional() }),
  z.object({ act: z.literal("name"), displayName: z.string().trim().min(2).max(60) }),
  z.object({ act: z.literal("revoke"), id: z.number().int() }),
  z.object({ act: z.literal("revokeOthers") }),
  z.object({ act: z.literal("backup"), code: z.string().max(16) }),
  z.object({ act: z.literal("phoneStart"), phone: z.string().max(20), password: z.string().max(200), code2: z.string().max(16).optional() }),
  z.object({ act: z.literal("phoneVerify"), phone: z.string().max(20), code: z.string().max(10) }),
  z.object({ act: z.literal("phoneRemove"), password: z.string().max(200), code2: z.string().max(16).optional() }),
  z.object({ act: z.literal("delete"), password: z.string().max(200), code: z.string().max(16).optional(), confirm: z.literal("حذف") }),
  z.object({ act: z.literal("orgCreate"), name: z.string().trim().min(2).max(60), seats: z.number().int().min(2).max(500) }),
  z.object({ act: z.literal("orgInvite"), email: z.string().email().max(200) }),
  z.object({ act: z.literal("orgRemove"), email: z.string().max(200) }),
  z.object({ act: z.literal("orgAccept"), id: z.number().int() }),
  z.object({ act: z.literal("orgLeave") }),
]);

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`acct:${u.id}`, 30, 600_000)) return bad("تلاش زیاد است؛ چند دقیقه صبر کنید", 429);
  const p = A.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const d = p.data; const at = ip(req);
  const pw = async (x: string) => verifyPassword(x, (await db.query("SELECT password_hash FROM users WHERE id=$1", [u.id])).rows[0].password_hash);

  switch (d.act) {
    case "password": {
      if (!(await pw(d.current))) return bad("رمز فعلی درست نیست", 401);
      await db.query("UPDATE users SET password_hash=$2 WHERE id=$1", [u.id, await hashPassword(d.next)]);
      await db.query("DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2", [u.id, await currentTokenHash()]); // other devices signed out
      if (d.removePhone) {
        await db.query("UPDATE users SET phone=NULL, phone_verified_at=NULL WHERE id=$1", [u.id]);
        await db.query("DELETE FROM phone_otps WHERE user_id=$1", [u.id]); await logEvent(u.id, "phone-removed", at);
      }
      await logEvent(u.id, "password-changed", at); return NextResponse.json({ ok: true });
    }
    case "emailChange": { // a mistyped address at sign-up; one that has been proved stays
      if ((await db.query("SELECT 1 FROM users WHERE id=$1 AND email_verified_at IS NOT NULL", [u.id])).rowCount) return bad("ایمیل تأییدشده را نمی‌شود عوض کرد؛ به پشتیبانی پیام بدهید", 409);
      const no = await stepUp(u.id, d.password, d.code2); if (no) return bad(no, 401);
      const email = d.email.toLowerCase();
      if (!take(`mailv:${u.id}`, 5, 3600_000)) return bad("درخواست زیاد؛ بعداً امتحان کنید", 429);
      const c = await db.connect();
      try {
        await c.query("BEGIN");
        const r = await c.query("UPDATE users SET email=$2 WHERE id=$1 AND email_verified_at IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE email=$2 AND id<>$1)", [u.id, email]);
        if (!r.rowCount) { await c.query("ROLLBACK"); return bad("این ایمیل قبلاً ثبت شده است", 409); }
        // nothing mailed to the old address may still open this account
        await c.query("DELETE FROM password_resets WHERE user_id=$1", [u.id]); await c.query("DELETE FROM channel_codes WHERE user_id=$1 AND channel='email'", [u.id]);
        await c.query("UPDATE org_members SET email=$2 WHERE user_id=$1", [u.id, email]);
        await c.query("COMMIT");
      } catch (e) { await c.query("ROLLBACK"); if ((e as { code?: string }).code === "23505") return bad("این ایمیل قبلاً ثبت شده است", 409); throw e; } finally { c.release(); }
      await logEvent(u.id, "email-changed", at);
      return NextResponse.json({ sent: await startVerify(u.id, "email", { email }) });
    }
    case "name": {
      const verified = (await db.query("SELECT verified FROM users WHERE id=$1", [u.id])).rows[0].verified;
      const ne = nameError(d.displayName, verified); if (ne) return bad(ne, 422);
      await db.query("UPDATE users SET display_name=$2 WHERE id=$1", [u.id, d.displayName]); return NextResponse.json({ ok: true });
    }
    case "revoke": await db.query("DELETE FROM sessions WHERE user_id=$1 AND id=$2", [u.id, d.id]); await logEvent(u.id, "session-revoked", at); return NextResponse.json({ ok: true });
    case "revokeOthers": await db.query("DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2", [u.id, await currentTokenHash()]); await logEvent(u.id, "sessions-revoked", at); return NextResponse.json({ ok: true });
    case "backup": {
      if (!(await enabled(u.id))) return bad("اول ورود دومرحله‌ای را فعال کنید");
      if (!(await check(u.id, d.code))) return bad("کد درست نیست", 401);
      await logEvent(u.id, "backup-codes-new", at); return NextResponse.json({ codes: await newBackupCodes(u.id) });
    }
    case "phoneStart": {
      const ph = normPhone(d.phone); if (!ph) return bad("شماره‌ی موبایل معتبر نیست");
      if (limited(`smsv:${u.id}`, 5, 3600_000)) return bad("تعداد درخواست زیاد است", 429);
      if (await needsProof(u.id)) return bad(PROOF_FIRST, 403);
      const no = await stepUp(u.id, d.password, d.code2); if (no) return bad(no, 401);
      const taken = (await db.query("SELECT 1 FROM users WHERE phone=$1 AND id<>$2", [ph, u.id])).rowCount; if (taken) return bad("این شماره برای حساب دیگری ثبت شده است", 409);
      const e = await issueOtp(ph, "verify", u.id); if (e) return bad(e, 429); return NextResponse.json({ sent: true });
    }
    case "phoneVerify": {
      const ph = normPhone(d.phone); if (!ph) return bad("شماره‌ی موبایل معتبر نیست");
      const who = await checkOtp(ph, "verify", d.code); if (who !== u.id) return bad("کد درست نیست یا منقضی شده", 401);
      try { await db.query("UPDATE users SET phone=$2, phone_verified_at=now() WHERE id=$1", [u.id, ph]); } catch { return bad("این شماره برای حساب دیگری ثبت شده است", 409); }
      await logEvent(u.id, "phone-verified", at); await securityNotice(u.id, `شماره‌ی موبایل ورود حساب شما ثبت شد (…${ph.slice(-4)})`);
      return NextResponse.json({ ok: true });
    }
    case "phoneRemove": {
      const no = await stepUp(u.id, d.password, d.code2); if (no) return bad(no, 401);
      await db.query("UPDATE users SET phone=NULL, phone_verified_at=NULL WHERE id=$1", [u.id]); await db.query("DELETE FROM phone_otps WHERE user_id=$1", [u.id]);
      await logEvent(u.id, "phone-removed", at); await securityNotice(u.id, "شماره‌ی موبایل از حساب شما حذف شد");
      return NextResponse.json({ ok: true });
    }
    case "delete": {
      if (!(await pw(d.password))) return bad("رمز درست نیست", 401);
      if (!(await secondFactor(u.id, d.code))) return bad("کد ورود دومرحله‌ای لازم است", 401);
      const owns = (await db.query("SELECT 1 FROM orgs WHERE owner_id=$1", [u.id])).rowCount; if (owns) return bad("اول مالکیت سازمان را منتقل یا سازمان را حذف کنید");
      // the trade service holds the exchange keys: they must be gone before the account is
      if (tradeConfigured()) {
        try { await tradeCall("erase", u.id, {}, { ip: at }); }
        catch (e) { return bad(e instanceof TradeCallError && e.status === 409 ? e.message : "سرویس معاملات در دسترس نیست، پس کلید صرافی و سفارش‌های خودکار پاک نشدند. کمی بعد دوباره امتحان کنید.", 503); }
      }
      await logEvent(u.id, "account-deleted", at); await deleteAccount(u.id); await destroySession();
      return NextResponse.json({ ok: true });
    }
    case "orgCreate": {
      const inOrg = (await db.query("SELECT 1 FROM org_members WHERE user_id=$1 AND accepted_at IS NOT NULL", [u.id])).rowCount; if (inOrg) return bad("شما عضو یک سازمان هستید");
      const o = (await db.query("INSERT INTO orgs(name,owner_id,seats) VALUES($1,$2,$3) RETURNING id", [d.name, u.id, d.seats])).rows[0];
      await db.query("INSERT INTO org_members(org_id,user_id,email,role,accepted_at) VALUES($1,$2,lower($3),'owner',now())", [o.id, u.id, u.email]);
      return NextResponse.json({ ok: true });
    }
    case "orgInvite": case "orgRemove": {
      const o = (await db.query("SELECT o.id, o.seats, o.name FROM orgs o JOIN org_members m ON m.org_id=o.id WHERE m.user_id=$1 AND m.role IN ('owner','admin') AND m.accepted_at IS NOT NULL", [u.id])).rows[0];
      if (!o) return bad("فقط مدیر سازمان می‌تواند اعضا را تغییر دهد", 403);
      if (d.act === "orgRemove") { await db.query("DELETE FROM org_members WHERE org_id=$1 AND lower(email)=lower($2) AND role<>'owner'", [o.id, d.email]); return NextResponse.json({ ok: true }); }
      // count and insert under a lock on the organisation, so parallel invitations cannot pass the paid seats
      const c = await db.connect();
      try {
        await c.query("BEGIN");
        const seats = (await c.query("SELECT seats FROM orgs WHERE id=$1 FOR UPDATE", [o.id])).rows[0].seats;
        const n = (await c.query("SELECT count(*)::int n FROM org_members WHERE org_id=$1", [o.id])).rows[0].n;
        if (n >= seats) { await c.query("ROLLBACK"); return bad(`ظرفیت ${seats} نفره پر است`); }
        await c.query("INSERT INTO org_members(org_id,email) VALUES($1,lower($2)) ON CONFLICT DO NOTHING", [o.id, d.email]);
        await c.query("COMMIT");
      } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
      const target = (await db.query("SELECT id, email_verified_at FROM users WHERE email=lower($1) AND deleted_at IS NULL", [d.email])).rows[0];
      if (target) await notify(Number(target.id), target.email_verified_at ? `دعوت به سازمان «${o.name}» در نماگر` : "یک دعوت سازمانی دارید؛ برای دیدنش ایمیلتان را در صفحه‌ی حساب تأیید کنید", "/account").catch(() => {});
      return NextResponse.json({ ok: true });
    }
    case "orgAccept": {
      if (!(await db.query("SELECT 1 FROM users WHERE id=$1 AND email_verified_at IS NOT NULL", [u.id])).rowCount) return bad("اول ایمیل حسابتان را تأیید کنید", 403);
      const inOrg = (await db.query("SELECT 1 FROM org_members WHERE user_id=$1 AND accepted_at IS NOT NULL", [u.id])).rowCount; if (inOrg) return bad("اول از سازمان فعلی خارج شوید");
      const r = await db.query("UPDATE org_members SET user_id=$2, accepted_at=now() WHERE org_id=$1 AND lower(email)=lower($3) AND accepted_at IS NULL RETURNING 1", [d.id, u.id, u.email]);
      if (!r.rowCount) return bad("دعوت پیدا نشد", 404); await logEvent(u.id, "org-joined", at, String(d.id)); return NextResponse.json({ ok: true });
    }
    case "orgLeave": {
      const r = await db.query("DELETE FROM org_members WHERE user_id=$1 AND role<>'owner' RETURNING 1", [u.id]);
      if (!r.rowCount) return bad("مالک نمی‌تواند خارج شود؛ سازمان را از پنل حذف کنید");
      return NextResponse.json({ ok: true });
    }
  }
}
