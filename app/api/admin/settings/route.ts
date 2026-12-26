// Runtime settings: feature flags, signup, referral, billing switches, market hours, maintenance, support info, banners.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { staff, isErr } from "@/lib/server/admin";
import { FEATURES, SETTINGS, BOOK_BUDGET, BOOK_WEIGHT, getSetting, getRaw, putSetting, type SettingKey } from "@/lib/server/settings";
import { MAX_CUSTOM, sitePath } from "@/lib/shell/nav";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const path = z.string().max(200).refine(sitePath, "فقط نشانی صفحه‌های همین سایت (شروع با /)");
const link = z.object({ fa: z.string().min(1).max(60), href: path });
/** Menu overrides: renames, hidden flags and orders, plus (for the app menu only) a few links of the operator's own to pages of this site. */
const navSchema = (custom: number) => z.object({
  groups: z.array(z.object({ id: z.string().min(1).max(60), fa: z.string().max(40).optional(), hidden: z.boolean().optional(), items: z.array(z.string().max(200)).max(80).optional() })).max(20),
  items: z.record(z.string().max(200), z.object({ fa: z.string().max(60).optional(), sub: z.string().max(120).optional(), hidden: z.boolean().optional() })).refine((r) => Object.keys(r).length <= 200, "too many"),
  custom: z.array(z.object({ group: z.string().min(1).max(60), href: path, fa: z.string().min(1).max(60), sub: z.string().max(120).optional(), ic: z.string().regex(/^[a-z]{2,20}$/).optional() })).max(custom),
});
const SCHEMAS: Record<string, z.ZodType> = {
  features: z.object(Object.fromEntries(Object.keys(FEATURES).map((k) => [k, z.boolean()]))),
  signup: z.object({ open: z.boolean(), requireInvite: z.boolean(), smsLogin: z.boolean(), verifyEmail: z.boolean() }),
  referral: z.object({ enabled: z.boolean(), rewardDays: z.number().int().min(0).max(365), rewardPlan: z.string().max(30), firstPaymentOnly: z.boolean() }),
  billing: z.object({ periods: z.array(z.object({ months: z.number().int().min(1).max(36), fa: z.string().max(30), discount: z.number().min(0).max(0.9) })).min(1).max(8), vatPct: z.number().min(0).max(30), gatewayOpen: z.boolean(), freeForAll: z.boolean() }),
  market: z.object({ tseOpen: hhmm, tseClose: hhmm, tseDays: z.array(z.number().int().min(0).max(6)).max(7), holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(400) }),
  maintenance: z.object({ enabled: z.boolean(), message: z.string().max(300), readOnly: z.boolean() }),
  support: z.object({ email: z.union([z.literal(""), z.string().email()]), telegram: z.string().max(60), phone: z.string().max(30), hours: z.string().max(100), slaHours: z.number().int().min(1).max(240) }),
  benchmarks: z.object({ inflationPct: z.number().min(0).max(500), fixedIncomePct: z.number().min(0).max(500) }),
  alerts: z.object({ smsDailyCap: z.number().int().min(0).max(500), callDailyCap: z.number().int().min(0).max(50), emailDailyCap: z.number().int().min(0).max(2000), messengerDailyCap: z.number().int().min(0).max(5000), minCooldownMin: z.number().int().min(1).max(1440) }),
  widgets: z.object({ enabled: z.boolean(), domains: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i)).max(100) }),
  social: z.object({ dmStrangerPerDay: z.number().int().min(0).max(100), dmPerHour: z.number().int().min(1).max(1000), roomPerMinute: z.number().int().min(1).max(60) }),
  news: z.object({ enabled: z.boolean(), feeds: z.array(z.object({ name: z.string().min(1).max(40), url: z.string().url().regex(/^https:\/\//) })).max(40) }),
  careers: z.object({ roles: z.array(z.object({ title: z.string().min(2).max(80), team: z.string().max(40), type: z.string().max(40), desc: z.string().max(1500) })).max(30) }),
  site: z.object({ name: z.string().max(40), tagline: z.string().max(120), disclaimer: z.string().max(500) }),
  nav: navSchema(MAX_CUSTOM), siteNav: navSchema(0),
  seo: z.object({ title: z.string().max(70), description: z.string().max(200), ogImage: z.union([z.literal(""), z.string().max(300).regex(/^(\/(?!\/)[\w./-]+|https:\/\/\S+)$/)]), noindex: z.boolean() }),
  footer: z.object({ columns: z.array(z.object({ title: z.string().min(1).max(40), links: z.array(link).min(1).max(12) })).max(6), links: z.array(link).max(10),
    social: z.array(z.object({ name: z.string().min(1).max(30), url: z.string().url().max(200).regex(/^https:\/\//) })).max(10), note: z.string().max(300) }),
  // The order-book numbers guard the exchange's request limit: a full book costs BOOK_WEIGHT, and polling may not spend more than BOOK_BUDGET a minute.
  analysis: z.object({ bookEverySec: z.number().int().min(10).max(120), bookKeep: z.number().int().min(30).max(720), bookIdleSec: z.number().int().min(30).max(600), bookMaxWatched: z.number().int().min(1).max(10),
    bookMaxStarts: z.number().int().min(1).max(8), mapCoins: z.number().int().min(20).max(150), derivSymbols: z.array(z.string().regex(/^[A-Z0-9_]{2,20}$/)).max(60), breadthShare: z.number().min(0.1).max(0.95), breadthFloor: z.number().int().min(1).max(500) })
    .refine((a) => (a.bookMaxWatched * 60 / a.bookEverySec) * BOOK_WEIGHT <= BOOK_BUDGET, { path: ["bookMaxWatched"], message: "این تعداد نماد با این فاصله از سقف درخواست صرافی می‌گذرد؛ فاصله را بیشتر یا تعداد را کمتر کنید" })
    .refine((a) => a.bookIdleSec >= 2 * a.bookEverySec, { path: ["bookIdleSec"], message: "زمان رها کردن باید دست‌کم دو برابر فاصله‌ی دریافت باشد" }),
  defaults: z.object({ watchlist: z.array(z.string().regex(/^[A-Z0-9_]{2,24}$/)).min(1).max(30) }),
  banners: z.array(z.object({ id: z.string().max(40), text: z.string().min(1).max(300), link: z.string().max(300).regex(/^(\/|https:\/\/)/).optional().or(z.literal("")),
    kind: z.enum(["info", "warn", "promo"]), audience: z.enum(["all", "guests", "users", "free", "paid"]), starts: z.string().optional().or(z.literal("")), ends: z.string().optional().or(z.literal("")), dismissible: z.boolean() })).max(20),
  cannedReplies: z.array(z.object({ title: z.string().min(1).max(60), body: z.string().min(1).max(2000) })).max(50),
};
const AREA: Record<string, "settings" | "content" | "tickets"> = { banners: "content", cannedReplies: "tickets" };

export async function GET(req: NextRequest) {
  const one = req.nextUrl.searchParams.get("key");
  if (one && AREA[one]) { const s = await staff(req, AREA[one]); if (isErr(s)) return s; return NextResponse.json({ value: await getRaw(one, []) }); }
  const s = await staff(req, "settings"); if (isErr(s)) return s;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(SETTINGS)) out[k] = await getSetting(k as SettingKey);
  out.banners = await getRaw("banners", []); out.cannedReplies = await getRaw("cannedReplies", []);
  return NextResponse.json({ settings: out, features: FEATURES });
}
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null) as { key?: string; value?: unknown } | null;
  const key = b?.key ?? ""; const sch = SCHEMAS[key]; if (!sch) return NextResponse.json({ error: "کلید ناشناخته" }, { status: 400 });
  const s = await staff(req, AREA[key] ?? "settings"); if (isErr(s)) return s;
  const p = sch.safeParse(b!.value); if (!p.success) return NextResponse.json({ error: "مقدار نامعتبر: " + (p.error.issues[0]?.code === "custom" ? p.error.issues[0].message : p.error.issues[0]?.path.join(".") || p.error.issues[0]?.message) }, { status: 400 });
  await putSetting(key, p.data, s.id, s.ip); return NextResponse.json({ ok: true });
}
