// Admin panel access: role-based areas, 2FA required, same-origin writes, every change in the append-only admin_log.
import { NextRequest, NextResponse } from "next/server";
import { db } from "./db";
import { currentUser } from "./auth";
import { bad, ip, limited, sameOrigin } from "./http";
import { getRaw } from "./settings";
import { mergeRoles, type RoleMap } from "@/lib/admin/roles";

export const AREAS = {
  dashboard: "داشبورد", users: "کاربران", usersWrite: "تغییر کاربران", plans: "پلن‌ها و تخفیف", symbols: "نمادها و بازار", settings: "تنظیمات و فیچرها",
  content: "صفحات و بنرها", faq: "سؤالات متداول", tickets: "پشتیبانی", health: "سلامت داده و وضعیت", finance: "گزارش مالی", log: "گزارش فعالیت",
  subscriptions: "اشتراک‌ها و سازمان‌ها", broadcast: "اعلان همگانی", community: "محتوای کاربران و بازارچه", integrations: "API و اتصال‌ها", staff: "کارکنان و نقش‌ها",
} as const;
export type Area = keyof typeof AREAS;
/** Default roles. The live set (these with the panel's overrides, plus custom roles) comes from `roles()`. */
export const ROLES: Record<string, { fa: string; areas: Area[] }> = {
  admin: { fa: "مدیر کل", areas: Object.keys(AREAS) as Area[] },
  support: { fa: "پشتیبان", areas: ["users", "tickets", "faq", "health"] },
  finance: { fa: "مالی", areas: ["dashboard", "finance", "plans"] },
  content: { fa: "محتوا", areas: ["content", "faq"] },
  mod: { fa: "ناظر", areas: [] },
  user: { fa: "کاربر", areas: [] },
};
/** Roles as edited in the panel (cached with the other settings, so a change applies within seconds). */
export async function roles(): Promise<RoleMap> { return mergeRoles(ROLES, await getRaw<unknown>("roles", null), Object.keys(AREAS)); }
export type Staff = { id: number; role: string; ip: string; areas: Area[] };

/** Staff member allowed in this area, or null. Used by pages (no request object). */
export async function staffMember(): Promise<(Staff & { totp: boolean }) | null> {
  const u = await currentUser(); if (!u) return null;
  const r = (await db.query("SELECT role, totp_enabled_at IS NOT NULL AS totp FROM users WHERE id=$1 AND banned_at IS NULL", [u.id])).rows[0];
  const areas = ((await roles())[r?.role]?.areas ?? []) as Area[]; if (!areas.length) return null;
  return { id: u.id, role: r.role, ip: "", areas, totp: r.totp };
}
/** Guard for admin API routes. Returns the staff member or an error response. */
export async function staff(req: NextRequest, area: Area): Promise<Staff | NextResponse> {
  const write = req.method !== "GET";
  if (write && !sameOrigin(req)) return bad("forbidden", 403);
  const s = await staffMember(); if (!s) return bad("not found", 404); // do not reveal the panel exists
  if (!s.totp) return bad("برای ورود به پنل مدیریت، ورود دومرحله‌ای را در حساب خود فعال کنید", 403);
  if (!s.areas.includes(area)) return bad("دسترسی به این بخش را ندارید", 403);
  if (write && limited(`admin:${s.id}`, 120, 60_000)) return bad("درخواست زیاد", 429);
  return { ...s, ip: ip(req) };
}
export const isErr = (x: unknown): x is NextResponse => x instanceof NextResponse;
export async function adminLog(s: Staff, action: string, target: string | null, before: unknown, after: unknown) {
  await db.query("INSERT INTO admin_log(admin_id,action,target,before,after,ip) VALUES($1,$2,$3,$4,$5,$6)",
    [s.id, action, target, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after), s.ip]);
}
/** CSV with a BOM so Excel opens Persian text correctly. */
export function csv(name: string, rows: Record<string, unknown>[]) {
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const esc = (v: unknown) => { const s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v); const formula = /^[=+\-@\t\r]/.test(s); return formula || /[",\r\n]/.test(s) ? `"${(formula ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
  const body = "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
  return new NextResponse(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}.csv"`, "cache-control": "no-store" } });
}
