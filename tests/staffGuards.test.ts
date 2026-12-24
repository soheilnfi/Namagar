// Regression cases for the staff and moderator findings of the security audit.
import { describe, expect, it } from "vitest";
import { mayManage } from "../lib/admin/roles";
import { isMod, type Member } from "../lib/server/social";
import { csv } from "../lib/server/admin";

const member = (role: string, banned: boolean): Member => ({ id: 1, displayName: "x", handle: null, role, verified: false, banned, mutedUntil: null, ageDays: 1 });

describe("staff accounts", () => {
  it("can be changed by the admin only", () => {
    for (const target of ["admin", "mod", "support", "custom_role"]) { expect(mayManage("admin", target)).toBe(true); expect(mayManage("custom_role", target)).toBe(false); expect(mayManage("mod", target)).toBe(false); }
    expect(mayManage("mod", "user")).toBe(true);
  });
  it("lose moderation powers when banned", () => {
    for (const role of ["mod", "admin"]) { expect(isMod(member(role, false))).toBe(true); expect(isMod(member(role, true))).toBe(false); }
  });
});
describe("csv export", () => {
  it("quotes a bare carriage return so it cannot start a new row", async () => {
    const text = await csv("x", [{ a: "ab\r=1+1", b: "\r=2", c: "\t=3" }]).text();
    expect(text).toContain('"ab\r=1+1"'); expect(text).toContain("\"'\r=2\""); expect(text).toContain("\"'\t=3\"");
  });
});
