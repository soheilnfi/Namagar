// Regression cases for the sign-in findings of the security audit.
import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { safeNext } from "../lib/safeNext";
import { nameError } from "../lib/social/moderation";
import { take, giveBack } from "../lib/server/http";
import { ACCOUNT_LIMIT, PAIR_LIMIT, deviceToken, loginAttempt, trustedDevice } from "../lib/server/loginGuard";

beforeAll(() => { process.env.PORTFOLIO_KEY = randomBytes(32).toString("base64"); });

describe("redirect after sign-in", () => {
  it("stays on the site", () => {
    for (const v of ["/\\evil.example/x", "/\t/evil.example/x", "/\n/evil.example", "//evil.example", "/.//evil.example/x", "https://evil.example", "javascript:alert(1)", "", null])
      expect(safeNext(v)).toBe("/market");
  });
  it("keeps real paths", () => { expect(safeNext("/chart/BTCUSDT?tf=1h#x")).toBe("/chart/BTCUSDT?tf=1h#x"); expect(safeNext("/pricing?org=3")).toBe("/pricing?org=3"); });
});

describe("display names", () => {
  it("reserves official-sounding names, however they are spelled", () => {
    for (const n of ["پشتیبانی نماگر", "پشتيباني", "نما\u200Bگر", "تأیید شده", "مدیر", "مدیر\u200Cسایت", "Namagar Support", "admin"]) expect(nameError(n)).not.toBeNull();
  });
  it("lets ordinary names through, surnames that contain a reserved word included", () => {
    for (const n of ["سارا محمدی", "علی مدیری", "رضا رسمیان", "Sara M."]) expect(nameError(n)).toBeNull();
  });
  it("lets a verified account use them, but never a channel invitation", () => {
    expect(nameError("پشتیبانی نماگر", true)).toBeNull();
    expect(nameError("کانال تلگرام ما", true)).not.toBeNull();
  });
});

describe("attempt budgets", () => {
  it("does not count refused calls and hands attempts back", () => {
    expect([take("t:a", 2, 60_000), take("t:a", 2, 60_000), take("t:a", 2, 60_000)]).toEqual([true, true, false]);
    giveBack("t:a"); expect(take("t:a", 2, 60_000)).toBe(true);
  });
});

describe("sign-in lockout", () => {
  const fail = (email: string, ip: string, trusted = false) => loginAttempt(email, ip, trusted) !== null;
  it("limits one address quickly without locking the owner out", () => {
    for (let i = 0; i < PAIR_LIMIT; i++) expect(fail("a@x.test", "1.1.1.1")).toBe(true);
    expect(fail("a@x.test", "1.1.1.1")).toBe(false);
    expect(fail("a@x.test", "2.2.2.2")).toBe(true);
  });
  it("lets a remembered device in when many addresses have used up the account budget", () => {
    for (let i = 0; i < ACCOUNT_LIMIT; i++) fail("b@x.test", `10.0.0.${i}`);
    expect(fail("b@x.test", "3.3.3.3")).toBe(false);
    expect(fail("b@x.test", "3.3.3.3", true)).toBe(true);
  });
  it("does not count successful sign-ins", () => {
    for (let i = 0; i < 100; i++) { const a = loginAttempt("c@x.test", "4.4.4.4", false); expect(a).not.toBeNull(); a!.succeeded(); }
  });
  it("remembers a device only for the same account and password", () => {
    const t = deviceToken(7, "scrypt$a$b")!;
    expect(trustedDevice(t, 7, "scrypt$a$b")).toBe(true);
    expect(trustedDevice(t, 8, "scrypt$a$b")).toBe(false);
    expect(trustedDevice(t, 7, "scrypt$c$d")).toBe(false);
    expect(trustedDevice("garbage", 7, "scrypt$a$b")).toBe(false);
  });
});
