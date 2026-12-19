import { describe, expect, it } from "vitest";
import { normPhone } from "../lib/server/account";
import { newExpiry } from "../lib/billing/activate";

describe("phone normalisation", () => {
  it("accepts Iranian mobile formats, Persian digits included", () => {
    for (const s of ["09121234567", "9121234567", "+989121234567", "00989121234567", "۰۹۱۲۱۲۳۴۵۶۷", "0912 123 4567", "0912-123-4567"]) expect(normPhone(s)).toBe("989121234567");
  });
  it("rejects landlines and junk", () => { for (const s of ["02112345678", "0912123456", "091212345678", "abc", ""]) expect(normPhone(s)).toBeNull(); });
});
describe("subscription expiry", () => {
  it("extends the same plan from its current end", () => {
    const now = new Date("2026-01-01T00:00:00Z"); const end = new Date("2026-01-11T00:00:00Z");
    expect(newExpiry(now, { plan: "pro", expiresAt: end }, "pro", 1).toISOString()).toBe("2026-02-10T00:00:00.000Z");
  });
});
