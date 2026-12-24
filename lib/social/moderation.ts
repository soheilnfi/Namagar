// Automatic content checks (spec §12, §20). The filter is deliberately simple and explainable:
// it blocks what is never allowed (invitations to outside channels, phone numbers, promised profit)
// and sends borderline text (buy/sell instructions) to the review queue instead of guessing.
import { normalizeFa } from "../fmt";

export type Verdict = { action: "allow" | "review" | "block"; flags: string[]; message?: string };

const fold = (s: string) => normalizeFa(s).toLowerCase().replace(/[‌‏‎‪-‮]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

const CHANNEL = /(t\.me|telegram\.me|telegram|تلگرام|ایتا|eitaa|روبیکا|rubika|بله\.ai|ble\.ir|واتس[\s‌]?اپ|whatsapp|wa\.me|instagram|اینستا|@[a-z][a-z0-9_]{4,})/i;
const JOIN = /(کانال|گروه|پیج|عضو\s*شو|عضویت|جوین|join|vip|وی\s*آی\s*پی|دایرکت|پی\s*وی|پیوی)/i;
const PHONE = /(\+?98|0)?9\d{9}\b|\b0\d{2,3}[\s-]?\d{7,8}\b/;
const PROMISE = /(سود\s*(تضمینی|قطعی|حتمی|۱۰۰|100)|تضمین\s*(سود|برگشت)|بدون\s*ریسک|ضرر\s*نمی\s*کنید|قطعا\s*(سود|رشد))/;
const ADVICE = /(حتما\s*(بخرید|بخر|بفروشید|بفروش)|همین\s*الان\s*(بخرید|بخر|بفروشید)|سیگنال\s*(خرید|فروش|رایگان|vip)|فروش\s*سیگنال|بخرید\s*و\s*نگه\s*دارید|موقع\s*خرید\s*است|فوری\s*(بخرید|بفروشید))/;
const LINK = /https?:\/\/([^\s/]+)/gi;
const ALLOWED_HOSTS = /(^|\.)(codal\.ir|tsetmc\.com|sena\.ir|seo\.ir|ifb\.ir|ime\.co\.ir|cbi\.ir|amar\.org\.ir|wikipedia\.org)$/i;

export function scan(text: string): Verdict {
  const t = fold(text); const flags: string[] = [];
  if (CHANNEL.test(t) && JOIN.test(t)) flags.push("channel");
  else if (CHANNEL.test(t)) flags.push("external");
  if (PHONE.test(t)) flags.push("phone");
  if (PROMISE.test(t)) flags.push("promise");
  if (ADVICE.test(t)) flags.push("advice");
  for (const m of text.matchAll(LINK)) if (!ALLOWED_HOSTS.test(m[1])) { flags.push("link"); break; }
  if (/(.)\1{9,}/.test(t) || (t.match(/!|؟|\?/g)?.length ?? 0) > 15) flags.push("spammy");
  if (flags.some((f) => f === "channel" || f === "phone" || f === "promise"))
    return { action: "block", flags, message: flags.includes("promise") ? "وعده‌ی سود تضمینی مجاز نیست" : "دعوت به کانال یا گروه بیرونی و درج شماره‌ی تماس مجاز نیست" };
  if (flags.length) return { action: "review", flags };
  return { action: "allow", flags };
}

// Words that make a name sound like the platform or its staff; reserved for verified accounts.
const RESERVED_NAME = /(تایید|پشتیبانی|نماگر|سازمان\s*بورس|(?<!\p{L})(مدیر(یت)?|رسمی)(?!\p{L})|\b(namagar|support|official|admin)\b)/iu;
const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
const plainName = (s: string) => s.normalize("NFKC").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإ]/g, "ا").replace(/ي/g, "ی").replace(/ك/g, "ک");

/** A display name, checked the same way wherever it is set: sign-up, account page and public profile. */
export function nameError(name: string, verified = false): string | null {
  const v = scan(name); if (v.action !== "allow") return v.message ?? "نام نباید پیوند بیرونی، شماره یا دعوت به کانال داشته باشد";
  const n = plainName(name); // zero-width characters can hide a word or glue two together, so try both readings
  if (!verified && [n.replace(ZERO_WIDTH, ""), n.replace(ZERO_WIDTH, " ")].some((x) => RESERVED_NAME.test(x))) return "این نام برای حساب‌های تأییدشده رزرو است";
  return null;
}

/** Handles: 3–20 latin letters, digits or underscore; names that imitate the platform or staff are reserved. */
const RESERVED = ["namagar", "admin", "administrator", "support", "moderator", "mod", "staff", "official", "sebo", "seo", "codal", "tsetmc", "sena", "root", "system", "api", "help", "security"];
export function handleError(h: string, verifiedHandles: string[] = []): string | null {
  if (!/^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(h)) return "شناسه باید ۳ تا ۲۰ حرف لاتین، رقم یا _ باشد و با حرف شروع شود";
  const l = h.toLowerCase(); const squash = l.replace(/1/g, "i").replace(/0/g, "o").replace(/3/g, "e").replace(/[_0-9]/g, "");
  if (RESERVED.some((r) => (r.length > 3 ? l.includes(r) || squash.includes(r) : l === r || squash === r))) return "این شناسه رزرو شده است";
  if (verifiedHandles.some((v) => v.toLowerCase() !== l && lev(v.toLowerCase(), l) <= 2)) return "این شناسه شبیه شناسه‌ی یک حساب تأییدشده است";
  return null;
}
export function lev(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
}

/** Posting limits: new accounts get less room (spec §12 anti-abuse). */
export function postLimits(accountAgeDays: number) {
  const fresh = accountAgeDays < 7;
  return { ideasPerDay: fresh ? 2 : 10, commentsPerHour: fresh ? 10 : 60, listingsPerDay: fresh ? 1 : 5 };
}
