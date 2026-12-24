// Staff roles: defaults live in code, overrides and custom roles are stored in app_settings ("roles") and edited from the panel.
export type RoleDef = { fa: string; areas: string[] };
export type Role = RoleDef & { builtin: boolean; locked: boolean };
export type RoleMap = Record<string, Role>;

/** `admin` always holds every area and `user` never holds any: neither can be edited, so nobody can lock the panel shut or open it to everyone. */
export const LOCKED = ["admin", "user"];
/** Areas that only `admin` may hold. Whoever edits roles could hand themselves everything, so that area is never delegated. */
export const ADMIN_ONLY = ["staff"];
export const ROLE_ID = /^[a-z][a-z0-9_]{1,19}$/;
export const MAX_ROLES = 24;

const tidy = (areas: unknown, all: string[]) => Array.isArray(areas) ? all.filter((a) => areas.includes(a) && !ADMIN_ONLY.includes(a)) : [];

/** Defaults with the stored overrides applied. Anything invalid in storage is dropped instead of trusted. */
export function mergeRoles(defaults: Record<string, RoleDef>, stored: unknown, all: string[]): RoleMap {
  const out: RoleMap = {};
  for (const [id, d] of Object.entries(defaults)) out[id] = { fa: d.fa, areas: id === "admin" ? [...all] : tidy(d.areas, all), builtin: true, locked: LOCKED.includes(id) };
  if (stored && typeof stored === "object" && !Array.isArray(stored)) for (const [id, v] of Object.entries(stored as Record<string, unknown>)) {
    if (LOCKED.includes(id) || !ROLE_ID.test(id) || !v || typeof v !== "object") continue;
    if (!out[id] && Object.keys(out).length >= MAX_ROLES) continue;
    const x = v as { fa?: unknown; areas?: unknown }; const fa = typeof x.fa === "string" ? x.fa.trim().slice(0, 30) : "";
    out[id] = { fa: fa || out[id]?.fa || id, areas: tidy(x.areas, all), builtin: !!out[id], locked: false };
  }
  return out;
}

/** What an edit of one role is allowed to store, or the reason it is refused. */
export function cleanRole(id: string, fa: string, areas: string[], all: string[]): RoleDef | string {
  if (!ROLE_ID.test(id)) return "شناسه‌ی نقش: حروف کوچک انگلیسی، عدد و زیرخط، ۲ تا ۲۰ نویسه";
  if (LOCKED.includes(id)) return "این نقش قابل تغییر نیست";
  const name = fa.trim(); if (name.length < 2 || name.length > 30) return "نام نقش: ۲ تا ۳۰ نویسه";
  if (areas.some((a) => ADMIN_ONLY.includes(a))) return "این دسترسی فقط برای مدیر کل است";
  if (areas.some((a) => !all.includes(a))) return "دسترسی ناشناخته";
  return { fa: name, areas: all.filter((a) => areas.includes(a)) };
}

/** Changing this user's role must never leave the panel without a single admin. */
export const leavesNoAdmin = (current: string, next: string, admins: number) => current === "admin" && next !== "admin" && admins <= 1;

/**
 * Banning, muting, signing out, resetting 2FA or changing the plan of a staff account is the admin's call; other roles
 * act on plain members only. With "never on yourself", this also keeps the panel from losing its last active admin.
 */
export const mayManage = (actorRole: string, targetRole: string) => actorRole === "admin" || targetRole === "user";
