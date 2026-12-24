import { describe, expect, it } from "vitest";
import { cleanRole, leavesNoAdmin, mergeRoles } from "../lib/admin/roles";

const ALL = ["dashboard", "users", "tickets", "finance", "staff"];
const DEF = { admin: { fa: "مدیر کل", areas: ALL }, support: { fa: "پشتیبان", areas: ["users", "tickets"] }, user: { fa: "کاربر", areas: [] } };

describe("mergeRoles", () => {
  it("returns the defaults when nothing is stored", () => {
    const r = mergeRoles(DEF, null, ALL);
    expect(r.support).toEqual({ fa: "پشتیبان", areas: ["users", "tickets"], builtin: true, locked: false });
    expect(r.admin.areas).toEqual(ALL); expect(r.admin.locked).toBe(true);
  });
  it("applies an override to a built-in role and adds a custom one", () => {
    const r = mergeRoles(DEF, { support: { fa: "پشتیبان ارشد", areas: ["tickets", "finance"] }, sales: { fa: "فروش", areas: ["finance"] } }, ALL);
    expect(r.support).toMatchObject({ fa: "پشتیبان ارشد", areas: ["tickets", "finance"], builtin: true });
    expect(r.sales).toEqual({ fa: "فروش", areas: ["finance"], builtin: false, locked: false });
  });
  it("never lets storage change admin or user, or hand out the staff area", () => {
    const r = mergeRoles(DEF, { admin: { fa: "x", areas: [] }, user: { fa: "x", areas: ["users"] }, sales: { fa: "فروش", areas: ["staff", "users", "nope"] } }, ALL);
    expect(r.admin).toMatchObject({ fa: "مدیر کل", areas: ALL }); expect(r.user.areas).toEqual([]);
    expect(r.sales.areas).toEqual(["users"]);
  });
  it("drops malformed entries", () => {
    const r = mergeRoles(DEF, { "Bad Id": { fa: "x", areas: [] }, ok_1: "nope", fine: { areas: "users" } }, ALL);
    expect(Object.keys(r).sort()).toEqual(["admin", "fine", "support", "user"]);
    expect(r.fine).toMatchObject({ fa: "fine", areas: [] });
  });
});

describe("cleanRole", () => {
  it("accepts a valid role and keeps the areas in canonical order", () => expect(cleanRole("sales", " فروش ", ["finance", "users"], ALL)).toEqual({ fa: "فروش", areas: ["users", "finance"] }));
  it("refuses locked roles, the staff area, unknown areas and bad ids", () => {
    for (const x of [cleanRole("admin", "مدیر", [], ALL), cleanRole("sales", "فروش", ["staff"], ALL), cleanRole("sales", "فروش", ["nope"], ALL), cleanRole("Sales", "فروش", [], ALL), cleanRole("sales", "ف", [], ALL)]) expect(typeof x).toBe("string");
  });
});

describe("leavesNoAdmin", () => {
  it("blocks demoting the only admin and nothing else", () => {
    expect(leavesNoAdmin("admin", "support", 1)).toBe(true);
    expect(leavesNoAdmin("admin", "support", 2)).toBe(false);
    expect(leavesNoAdmin("support", "user", 1)).toBe(false);
    expect(leavesNoAdmin("admin", "admin", 1)).toBe(false);
  });
});
