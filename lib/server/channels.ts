// Alert delivery channels (spec §8): email (SMTP over TLS), Telegram and Bale bots, Eitaa (eitaayar), SMS and
// voice call (Kavenegar), on top of in-app, browser push and webhook. A channel works only after the user
// verified it; SMS and calls have a daily cap; quiet hours hold everything except in-app.
import { connect } from "node:tls";
import { randomBytes, randomInt } from "node:crypto";
import { db } from "./db";
import { seal, open } from "./crypto";
import { reply } from "../bots/commands";
import { limited } from "./http";
import { watch } from "../tse/server";
import { getSetting } from "./settings";
import { inQuiet } from "../alerts/advanced";

export const CHANNELS = ["inapp", "push", "webhook", "email", "telegram", "bale", "eitaa", "sms", "call"] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_FA: Record<Channel, string> = { inapp: "درون برنامه", push: "اعلان مرورگر", webhook: "وب‌هوک", email: "ایمیل", telegram: "تلگرام", bale: "بله", eitaa: "ایتا", sms: "پیامک", call: "تماس صوتی" };
const dev = process.env.NODE_ENV !== "production";
/** Which channels the server can send on (credentials present; everything prints to the log in development). */
export function configured(): Record<Channel, boolean> {
  return { inapp: true, push: true, webhook: true, email: !!process.env.SMTP_HOST || dev, telegram: !!process.env.TELEGRAM_BOT_TOKEN, bale: !!process.env.BALE_BOT_TOKEN,
    eitaa: true, sms: !!process.env.KAVENEGAR_API_KEY || dev, call: !!process.env.KAVENEGAR_API_KEY || dev };
}

// ---- email: a minimal SMTP client (implicit TLS, AUTH PLAIN). No dependency, plain text only. ----
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const host = process.env.SMTP_HOST; const from = process.env.SMTP_FROM || process.env.SMTP_USER || "";
  if (!host) { if (dev) { console.log(`[email:dev] to ${to}: ${subject}\n${text}`); return true; } return false; }
  if (/[\r\n]/.test(to + subject + from)) return false; // header injection
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
  const body = [`From: ${from}`, `To: ${to}`, `Subject: =?UTF-8?B?${b64(subject)}?=`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", `Date: ${new Date().toUTCString()}`, "", b64(text).replace(/.{76}/g, "$&\r\n")].join("\r\n");
  return new Promise((resolve) => {
    const sock = connect({ host, port: Number(process.env.SMTP_PORT || 465), servername: host }); sock.setTimeout(15000);
    const steps = [`EHLO namagar`, `AUTH PLAIN ${b64(`\0${process.env.SMTP_USER ?? ""}\0${process.env.SMTP_PASS ?? ""}`)}`, `MAIL FROM:<${from.replace(/.*<|>.*/g, "")}>`, `RCPT TO:<${to}>`, "DATA", `${body}\r\n.`, "QUIT"];
    let i = -1; let buf = ""; const done = (ok: boolean) => { sock.destroy(); resolve(ok); };
    sock.on("data", (d) => {
      buf += d.toString(); if (!/\r\n$/.test(buf)) return; const lines = buf.trim().split("\r\n"); const last = lines[lines.length - 1]; if (/^\d{3}-/.test(last)) return; buf = "";
      const code = Number(last.slice(0, 3)); if (code >= 400) return done(false);
      i++; if (i >= steps.length) return done(true); if (steps[i] === "QUIT") { sock.write("QUIT\r\n"); return done(true); }
      sock.write(steps[i] + "\r\n");
    });
    sock.on("error", () => done(false)); sock.on("timeout", () => done(false));
  });
}

// ---- messengers ----
const BOT: Record<"telegram" | "bale", { base: string; token?: string; name?: string; link: (n: string, c: string) => string }> = {
  telegram: { base: "https://api.telegram.org/bot", token: process.env.TELEGRAM_BOT_TOKEN, name: process.env.TELEGRAM_BOT_NAME, link: (n, c) => `https://t.me/${n}?start=${c}` },
  bale: { base: "https://tapi.bale.ai/bot", token: process.env.BALE_BOT_TOKEN, name: process.env.BALE_BOT_NAME, link: (n, c) => `https://ble.ir/${n}?start=${c}` },
};
async function botSend(ch: "telegram" | "bale", chatId: string, text: string) {
  const b = BOT[ch]; if (!b.token) return false;
  const r = await fetch(`${b.base}${b.token}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }), signal: AbortSignal.timeout(10000) }).catch(() => null);
  return !!r?.ok;
}
async function eitaaSend(token: string, chatId: string, text: string) {
  const r = await fetch(`https://eitaayar.ir/api/${encodeURIComponent(token)}/sendMessage`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ chat_id: chatId, text }), signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!r?.ok) return false; const j = await r.json().catch(() => null); return !!j?.ok;
}
/** One-time link code for Telegram/Bale: the user opens the bot with it; the worker matches it. 10 minutes. */
export async function startLink(userId: number, ch: "telegram" | "bale") {
  const b = BOT[ch]; if (!b.token || !b.name) return null;
  const code = randomBytes(9).toString("base64url");
  await db.query("DELETE FROM channel_codes WHERE user_id=$1 AND channel=$2", [userId, ch]);
  await db.query("INSERT INTO channel_codes(code,user_id,channel,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')", [code, userId, ch]);
  return { code, url: b.link(b.name, code) };
}
/** Eitaa and email: send a 6-digit code to the target; the user types it back. */
export async function startVerify(userId: number, ch: "eitaa" | "email", target: { token?: string; chatId?: string; email?: string }) {
  const code = String(randomInt(100000, 1000000));
  const ok = ch === "email" ? await sendEmail(target.email!, "کد تأیید نماگر", `کد تأیید ایمیل شما در نماگر: ${code}\nاین کد ۱۰ دقیقه اعتبار دارد.`)
    : await eitaaSend(target.token!, target.chatId!, `کد اتصال نماگر: ${code}`);
  if (!ok) return false;
  await db.query("DELETE FROM channel_codes WHERE user_id=$1 AND channel=$2", [userId, ch]);
  await db.query("INSERT INTO channel_codes(code,user_id,channel,pending,expires_at) VALUES($1,$2,$3,$4,now()+interval '10 minutes')", [`${ch}:${userId}:${code}`, userId, ch, seal(target, `chan:${userId}`)]);
  return true;
}
export async function confirmVerify(userId: number, ch: "eitaa" | "email", code: string) {
  const r = (await db.query("DELETE FROM channel_codes WHERE code=$1 AND user_id=$2 AND expires_at>now() RETURNING pending", [`${ch}:${userId}:${code.trim()}`, userId])).rows[0];
  if (!r) return false;
  const t = open<{ token?: string; chatId?: string; email?: string }>(r.pending, `chan:${userId}`);
  if (ch === "email") return !!(await db.query("UPDATE users SET email_verified_at=now() WHERE id=$1 AND lower(email)=lower($2)", [userId, t.email])).rowCount;
  await db.query("INSERT INTO channel_links(user_id,channel,target) VALUES($1,'eitaa',$2) ON CONFLICT (user_id,channel) DO UPDATE SET target=EXCLUDED.target, linked_at=now()", [userId, seal(t, `chan:${userId}`)]);
  return true;
}
/** Poll Telegram/Bale for "/start <code>" messages (called by the alert worker). */
async function tseNamesList() { const s = await watch().catch(() => null); return (s?.rows ?? []).filter((r) => r.kind === "stock").map((r) => ({ symbol: `TSE_${r.insCode}`, name: r.symbol })); }
export async function pollBots() {
  // each bot on its own, and each message on its own: one that fails is logged and left behind, never retried forever
  await Promise.all((["telegram", "bale"] as const).map((ch) => pollBot(ch).catch((e) => console.warn("bot", ch, (e as Error).message))));
}
type Update = { update_id: number; message?: { chat?: { id: number }; text?: string } };
async function pollBot(ch: "telegram" | "bale") {
  const b = BOT[ch]; if (!b.token) return;
  const off = Number((await db.query("SELECT offset_id FROM bot_offsets WHERE channel=$1", [ch])).rows[0]?.offset_id ?? 0);
  const r = await fetch(`${b.base}${b.token}/getUpdates?timeout=0&offset=${off + 1}`, { signal: AbortSignal.timeout(8000) }).then((x) => x.json()).catch(() => null);
  let max = off;
  for (const u of (r?.result ?? []) as Update[]) {
    max = Math.max(max, u.update_id);
    await answer(ch, u).catch((e) => console.warn("bot", ch, "update", u.update_id, (e as Error).message));
  }
  if (max > off) await db.query("INSERT INTO bot_offsets(channel,offset_id) VALUES($1,$2) ON CONFLICT (channel) DO UPDATE SET offset_id=EXCLUDED.offset_id", [ch, max]);
}
async function answer(ch: "telegram" | "bale", u: Update) {
  const txt = u.message?.text?.trim() ?? ""; const m = /^\/start\s+([\w-]{8,20})$/.exec(txt); const chat = u.message?.chat?.id; if (chat == null || !txt) return;
  if (!m) { if (!limited(`bot:${ch}:${chat}`, 20, 60_000)) await botSend(ch, String(chat), await reply(txt.slice(0, 60), await tseNamesList())); return; }
  const row = (await db.query("DELETE FROM channel_codes WHERE code=$1 AND channel=$2 AND expires_at>now() RETURNING user_id", [m[1], ch])).rows[0];
  if (!row) { await botSend(ch, String(chat), "این کد معتبر نیست یا منقضی شده. از صفحه‌ی هشدارهای نماگر دوباره «اتصال» را بزنید."); return; }
  await db.query("INSERT INTO channel_links(user_id,channel,target) VALUES($1,$2,$3) ON CONFLICT (user_id,channel) DO UPDATE SET target=EXCLUDED.target, linked_at=now()", [row.user_id, ch, seal({ chatId: String(chat) }, `chan:${row.user_id}`)]);
  await botSend(ch, String(chat), "حساب نماگر شما وصل شد. هشدارها از این پس این‌جا هم می‌آیند.");
}
/** Channels this user can receive on right now (verified and configured). */
export async function userChannels(userId: number) {
  const u = (await db.query("SELECT email, email_verified_at, phone, phone_verified_at, alert_prefs FROM users WHERE id=$1", [userId])).rows[0];
  const links = (await db.query("SELECT channel, linked_at FROM channel_links WHERE user_id=$1", [userId])).rows;
  const wh = (await db.query("SELECT 1 FROM webhooks WHERE user_id=$1", [userId]).catch(() => ({ rowCount: 0 }))).rowCount;
  const push = (await db.query("SELECT 1 FROM push_subscriptions WHERE user_id=$1 LIMIT 1", [userId]).catch(() => ({ rowCount: 0 }))).rowCount;
  const cfg = configured();
  const ready: Record<Channel, boolean> = { inapp: true, push: !!push, webhook: !!wh, email: !!u.email_verified_at && cfg.email, telegram: links.some((l) => l.channel === "telegram") && cfg.telegram,
    bale: links.some((l) => l.channel === "bale") && cfg.bale, eitaa: links.some((l) => l.channel === "eitaa"), sms: !!u.phone_verified_at && cfg.sms, call: !!u.phone_verified_at && cfg.call };
  return { ready, configured: cfg, email: u.email as string, emailVerified: !!u.email_verified_at, phone: u.phone_verified_at ? (u.phone as string) : null, prefs: (u.alert_prefs ?? {}) as Prefs, links: links.map((l) => l.channel as string) };
}
export type Prefs = { quietFrom?: string; quietTo?: string; detailed?: boolean };

/**
 * Send one alert message on the chosen channels. In-app is recorded by the caller. Returns what happened per channel.
 * `secret` is the long form (amounts); insecure channels get `short` unless the user asked for detail.
 */
export async function deliverExternal(userId: number, alertId: number | null, channels: string[], msg: { full: string; short?: string; title?: string }) {
  const want = channels.filter((c) => c !== "inapp" && c !== "push" && c !== "webhook") as Channel[]; if (!want.length) return {};
  const me = await userChannels(userId); const out: Record<string, string> = {};
  if (inQuiet(me.prefs)) { for (const c of want) out[c] = "quiet"; return out; }
  const caps = await getSetting("alerts");
  const used = async (c: string) => Number((await db.query("SELECT count(*) n FROM alert_deliveries WHERE user_id=$1 AND channel=$2 AND ok AND created_at > now()-interval '1 day'", [userId, c])).rows[0].n);
  const insecure = me.prefs.detailed ? msg.full : msg.short ?? msg.full;
  const links = new Map((await db.query("SELECT channel, target FROM channel_links WHERE user_id=$1", [userId])).rows.map((r) => [r.channel, open<{ chatId: string; token?: string }>(r.target, `chan:${userId}`)]));
  for (const c of want) {
    if (!me.ready[c]) { out[c] = "not-linked"; continue; }
    const cap = c === "sms" ? caps.smsDailyCap : c === "call" ? caps.callDailyCap : c === "email" ? caps.emailDailyCap : caps.messengerDailyCap;
    if ((await used(c)) >= cap) { out[c] = "cap"; await db.query("INSERT INTO alert_deliveries(user_id,alert_id,channel,ok,error) VALUES($1,$2,$3,false,'daily cap')", [userId, alertId, c]); continue; }
    let ok = false;
    try {
      if (c === "email") ok = await sendEmail(me.email, msg.title ?? "هشدار نماگر", `${msg.full}\n\n— نماگر`);
      else if (c === "telegram" || c === "bale") ok = await botSend(c, links.get(c)!.chatId, insecure);
      else if (c === "eitaa") { const l = links.get("eitaa")!; ok = await eitaaSend(l.token!, l.chatId, insecure); }
      else if (c === "sms") { const { sendSms } = await import("./account"); ok = await sendSms(me.phone!, `${insecure}\nلغو: namagar.ir/alerts`); }
      else if (c === "call") ok = await voiceCall(me.phone!, insecure);
    } catch { ok = false; }
    out[c] = ok ? "ok" : "failed";
    await db.query("INSERT INTO alert_deliveries(user_id,alert_id,channel,ok,error) VALUES($1,$2,$3,$4,$5)", [userId, alertId, c, ok, ok ? null : "send failed"]);
  }
  return out;
}
async function voiceCall(phone: string, text: string) {
  const key = process.env.KAVENEGAR_API_KEY;
  if (!key) { if (dev) { console.log(`[call:dev] to ${phone}: ${text}`); return true; } return false; }
  const r = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(key)}/call/maketts.json?receptor=0${phone.slice(2)}&message=${encodeURIComponent(text.slice(0, 200))}`, { signal: AbortSignal.timeout(10000) }).catch(() => null);
  return !!r?.ok;
}
export const linkUrlAvailable = (ch: "telegram" | "bale") => !!BOT[ch].token && !!BOT[ch].name;
