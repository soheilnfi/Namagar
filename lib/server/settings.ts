// Runtime settings: typed defaults in code, overrides in app_settings (edited from the admin panel), cached briefly.
import { db } from "./db";

export const SETTINGS = {
  referral: { enabled: true, rewardDays: 14, rewardPlan: "basic", firstPaymentOnly: true },
  signup: { open: true, requireInvite: false, smsLogin: true },
} as const satisfies Record<string, Record<string, unknown>>;
type Widen<T> = { -readonly [K in keyof T]: T[K] extends string ? string : T[K] extends number ? number : T[K] extends boolean ? boolean : T[K] extends readonly (infer U)[] ? U[] : Widen<T[K]> };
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
  return { ...(SETTINGS[key] as Settings[K]), ...(stored ?? {}) };
}
/** Raw stored value for keys without code defaults (lists such as banners). */
export async function getRaw<T>(key: string, fallback: T): Promise<T> { const v = (await load()).get(key); return (v as T) ?? fallback; }
export async function putSetting(key: string, value: unknown, adminId: number, ip: string | null) {
  const before = (await db.query("SELECT value FROM app_settings WHERE key=$1", [key])).rows[0]?.value ?? null;
  await db.query("INSERT INTO app_settings(key,value,updated_by) VALUES($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()", [key, JSON.stringify(value), adminId]);
  await db.query("INSERT INTO admin_log(admin_id,action,target,before,after,ip) VALUES($1,'setting',$2,$3,$4,$5)", [adminId, key, before == null ? null : JSON.stringify(before), JSON.stringify(value), ip]);
  invalidateSettings();
}
