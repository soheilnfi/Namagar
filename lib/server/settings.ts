// Runtime settings: typed defaults in code, overrides in app_settings (edited from the admin panel), cached briefly.
import { db } from "./db";

export const FEATURES = {
  chart: "چارت", charts: "چند چارت", screener: "فیلتر", script: "اسکریپت و بک‌تست", paper: "معامله‌ی کاغذی", trade: "معامله‌ی واقعی",
  assistant: "دستیار هوش مصنوعی", portfolio: "پرتفوی", alerts: "هشدارها", market: "دیده‌بان بورس", funds: "صندوق و اوراق", options: "آپشن",
  codal: "کدال", tools: "ابزار طلا و رمزارز", ideas: "تحلیل‌ها", marketScripts: "بازارچه‌ی اسکریپت", learn: "آموزش", developers: "API توسعه‌دهندگان", support: "پشتیبانی",
} as const;
export type Feature = keyof typeof FEATURES;
export const SETTINGS = {
  referral: { enabled: true, rewardDays: 14, rewardPlan: "basic", firstPaymentOnly: true },
  signup: { open: true, requireInvite: false, smsLogin: true },
  features: Object.fromEntries(Object.keys(FEATURES).map((k) => [k, true])) as Record<Feature, boolean>,
  billing: { periods: [{ months: 1, fa: "ماهانه", discount: 0 }, { months: 3, fa: "سه‌ماهه", discount: 0.1 }, { months: 12, fa: "سالانه", discount: 0.2 }], vatPct: 0, gatewayOpen: true },
  market: { tseOpen: "08:45", tseClose: "12:40", tseDays: [6, 0, 1, 2, 3], holidays: [] as string[] },
  maintenance: { enabled: false, message: "در حال به‌روزرسانی هستیم؛ تا دقایقی دیگر برمی‌گردیم.", readOnly: true },
  support: { email: "", telegram: "", phone: "", hours: "شنبه تا چهارشنبه، ۹ تا ۱۷", slaHours: 24 },
  benchmarks: { inflationPct: 35, fixedIncomePct: 28 },
  alerts: { smsDailyCap: 10, callDailyCap: 3, emailDailyCap: 50, messengerDailyCap: 300, minCooldownMin: 1 },
  widgets: { enabled: true, domains: [] as string[] },
  social: { dmStrangerPerDay: 5, dmPerHour: 60, roomPerMinute: 6 },
  news: { feeds: [] as { name: string; url: string }[], enabled: true },
  careers: { roles: [] as { title: string; team: string; type: string; desc: string }[] },
  site: { name: "", tagline: "", disclaimer: "نماگر ابزار تحلیل است. هیچ عدد یا نمودار این سایت توصیه‌ی خرید یا فروش نیست." },
} as const satisfies Record<string, Record<string, unknown>>;
type Widen<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean : T extends readonly (infer U)[] ? Widen<U>[] : { -readonly [K in keyof T]: Widen<T[K]> };
export type Settings = { [K in keyof typeof SETTINGS]: Widen<(typeof SETTINGS)[K]> };
export type SettingKey = keyof Settings;

let cache: { at: number; v: Map<string, unknown> } | null = null;
export function invalidateSettings() { cache = null; }
async function load() {
  if (cache && Date.now() - cache.at < 15_000) return cache.v;
  const r = await db.query("SELECT key, value FROM app_settings").catch(() => ({ rows: [] as { key: string; value: unknown }[] }));
  cache = { at: Date.now(), v: new Map(r.rows.map((x) => [x.key, x.value])) }; return cache.v;
}
/** Setting with defaults merged in (unknown stored keys are ignored, missing ones take the default). */
export async function getSetting<K extends SettingKey>(key: K): Promise<Settings[K]> {
  const stored = (await load()).get(key) as Partial<Settings[K]> | undefined;
  return { ...(SETTINGS[key] as unknown as Settings[K]), ...(stored ?? {}) };
}
/** Raw stored value for keys without code defaults (lists such as banners). */
export async function getRaw<T>(key: string, fallback: T): Promise<T> { const v = (await load()).get(key); return (v as T) ?? fallback; }
/**
 * Synchronous read for code paths that cannot await (market hours, feature checks in render helpers):
 * returns the last loaded value (or the default) and refreshes in the background.
 */
export function settingSync<K extends SettingKey>(key: K): Settings[K] {
  if (!cache || Date.now() - cache.at > 15_000) load().catch(() => {});
  const stored = cache?.v.get(key) as Partial<Settings[K]> | undefined;
  return { ...(SETTINGS[key] as unknown as Settings[K]), ...(stored ?? {}) };
}
export type Banner = { id: string; text: string; link?: string; kind: "info" | "warn" | "promo"; audience: "all" | "guests" | "users" | "free" | "paid"; starts?: string; ends?: string; dismissible: boolean };
export async function activeBanners(): Promise<Banner[]> {
  const now = Date.now();
  return (await getRaw<Banner[]>("banners", [])).filter((b) => (!b.starts || Date.parse(b.starts) <= now) && (!b.ends || Date.parse(b.ends) > now));
}
export async function putSetting(key: string, value: unknown, adminId: number, ip: string | null) {
  const before = (await db.query("SELECT value FROM app_settings WHERE key=$1", [key])).rows[0]?.value ?? null;
  await db.query("INSERT INTO app_settings(key,value,updated_by) VALUES($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()", [key, JSON.stringify(value), adminId]);
  await db.query("INSERT INTO admin_log(admin_id,action,target,before,after,ip) VALUES($1,'setting',$2,$3,$4,$5)", [adminId, key, before == null ? null : JSON.stringify(before), JSON.stringify(value), ip]);
  invalidateSettings();
}
