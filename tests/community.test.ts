import { describe, expect, it } from "vitest";
import { contestError, contestState, listingWhere, LISTING_FILTERS } from "../lib/admin/community";

const base = { title: "دی", currency: "USDT" as const, initial: 10000, startsAt: "2026-12-25T08:00:00.000Z", endsAt: "2027-01-24T08:00:00.000Z" };

describe("contest rules", () => {
  it("accepts a well-formed contest", () => { expect(contestError(base)).toBeNull(); });
  it("wants the end after the start", () => {
    expect(contestError({ ...base, endsAt: base.startsAt })).toMatch(/پایان/);
    expect(contestError({ ...base, endsAt: "2026-12-01T00:00:00.000Z" })).toMatch(/پایان/);
  });
  it("rejects unreadable dates, a zero balance and a contest longer than a year", () => {
    expect(contestError({ ...base, startsAt: "دیروز" })).toMatch(/تاریخ/);
    expect(contestError({ ...base, initial: 0 })).toMatch(/موجودی/);
    expect(contestError({ ...base, endsAt: "2028-12-25T08:00:00.000Z" })).toMatch(/یک سال/);
  });
  it("freezes currency and balance once somebody has joined, but still lets dates and title move", () => {
    const prev = { currency: "USDT", initial: 10000 };
    expect(contestError({ ...base, initial: 5000 }, prev, 3)).toMatch(/شرکت‌کننده/);
    expect(contestError({ ...base, currency: "IRT" }, prev, 1)).toMatch(/شرکت‌کننده/);
    expect(contestError({ ...base, title: "بهمن", endsAt: "2027-02-01T08:00:00.000Z" }, prev, 3)).toBeNull();
    expect(contestError({ ...base, initial: 5000 }, prev, 0)).toBeNull(); // nobody joined yet: free to change
  });
  it("names the state from the clock", () => {
    const now = Date.parse("2027-01-01T00:00:00Z");
    expect(contestState(base.startsAt, base.endsAt, now)).toBe("running");
    expect(contestState("2027-02-01T00:00:00Z", "2027-03-01T00:00:00Z", now)).toBe("upcoming");
    expect(contestState("2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z", now)).toBe("ended");
    expect(contestState(base.startsAt, base.endsAt, Date.parse(base.endsAt))).toBe("ended"); // the end instant is already over
  });
});

describe("listing filter", () => {
  it("maps every known filter to a fixed condition", () => {
    for (const f of LISTING_FILTERS) expect(listingWhere(f)).toMatch(/^(TRUE|l\.[a-z_]+( [=>] ('protected'|0))?)$/);
    expect(listingWhere("paid")).toBe("l.price_toman > 0"); expect(listingWhere("hidden")).toBe("l.hidden");
  });
  it("never lets request text into the query", () => { expect(listingWhere("x'; DROP TABLE listings; --")).toBe("TRUE"); });
});
