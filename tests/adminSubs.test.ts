import { describe, expect, it } from "vitest";
import { daysLeft, endOfTehranDay, okLink, Segment, segmentFa, segmentWhere, subSource, subStatus } from "../lib/admin/subs";

const now = new Date("2026-12-24T08:00:00Z");
const inDays = (n: number) => new Date(now.getTime() + n * 86_400_000);

describe("subscription status", () => {
  it("splits running subscriptions at seven days", () => {
    expect(subStatus(inDays(30), now)).toBe("active");
    expect(subStatus(inDays(7), now)).toBe("expiring");
    expect(subStatus(inDays(0.5), now)).toBe("expiring");
    expect(subStatus(now, now)).toBe("expired");
    expect(subStatus(inDays(-3), now)).toBe("expired");
  });
  it("counts whole days left, negative after the end", () => {
    expect(daysLeft(inDays(2.2), now)).toBe(3);
    expect(daysLeft(inDays(-1.5), now)).toBe(-1);
  });
});

describe("subscription source", () => {
  it("takes the latest record", () => {
    const s = subSource("pro", [{ kind: "payment", at: "2026-11-01", plan: "pro" }, { kind: "grant", at: "2026-12-01", plan: "pro" }, { kind: "referral", at: null }]);
    expect(s?.kind).toBe("grant");
  });
  it("says nothing when the latest record is for another plan", () => {
    expect(subSource("pro", [{ kind: "payment", at: "2026-12-01", plan: "basic" }, { kind: "grant", at: "2026-10-01", plan: "pro" }])).toBeNull();
  });
  it("accepts a referral reward on any plan and nothing at all as unknown", () => {
    expect(subSource("basic", [{ kind: "referral", at: "2026-12-02" }, { kind: "payment", at: "2026-12-01", plan: "pro" }])?.kind).toBe("referral");
    expect(subSource("basic", [{ kind: "payment", at: null }, { kind: "admin", at: undefined }])).toBeNull();
  });
});

describe("broadcast segment", () => {
  const ranked = ["free", "basic", "pro"]; const paid = ["basic", "pro"];
  it("always leaves out banned and deleted accounts", () => {
    for (const seg of [{ kind: "all" }, { kind: "free" }, { kind: "paid" }, { kind: "staff" }, { kind: "plan", plan: "pro" }, { kind: "new", days: 7 }] as Segment[]) {
      const { where } = segmentWhere(seg, ranked, paid);
      expect(where).toContain("u.deleted_at IS NULL AND u.banned_at IS NULL");
    }
  });
  it("numbers its arguments from the given position", () => {
    const a = segmentWhere({ kind: "new", days: 14 }, ranked, paid, 3);
    expect(a.args).toEqual([14]); expect(a.where).toContain("$3"); expect(a.where).not.toContain("$1");
    const b = segmentWhere({ kind: "plan", plan: "pro" }, ranked, paid, 3);
    expect(b.args).toEqual([ranked, "pro"]); expect(b.where).toContain("$3::text[]"); expect(b.where.trim().endsWith("= $4")).toBe(true);
    const c = segmentWhere({ kind: "paid" }, ranked, paid);
    expect(c.args).toEqual([ranked, paid]); expect(c.where).toContain("= ANY($2::text[])");
    expect(segmentWhere({ kind: "free" }, ranked, paid).where).toContain("NOT coalesce(");
    expect(segmentWhere({ kind: "all" }, ranked, paid).args).toEqual([]);
  });
  it("never puts a value in the SQL text", () => {
    const { where } = segmentWhere({ kind: "plan", plan: "x'; DROP TABLE users;--" }, ranked, paid);
    expect(where).not.toContain("DROP");
  });
  it("validates its input", () => {
    expect(Segment.safeParse({ kind: "plan" }).success).toBe(false);
    expect(Segment.safeParse({ kind: "new", days: 0 }).success).toBe(false);
    expect(Segment.safeParse({ kind: "everyone" }).success).toBe(false);
    expect(Segment.safeParse({ kind: "new", days: 30 }).success).toBe(true);
  });
  it("names itself in Persian", () => {
    expect(segmentFa({ kind: "plan", plan: "pro" }, () => "حرفه‌ای")).toBe("دارندگان پلن حرفه‌ای");
    expect(segmentFa({ kind: "all" })).toBe("همه‌ی کاربران");
    expect(segmentFa({ kind: "new", days: 14 })).toBe("عضوهای ۱۴ روز اخیر");
  });
});

describe("broadcast link", () => {
  it("only allows a path inside the site", () => {
    expect(okLink("/pricing")).toBe(true); expect(okLink("/learn/اتریوم?x=1#a")).toBe(true);
    for (const bad of ["", "pricing", "https://evil.example", "//evil.example", "/\\evil.example", "/a b", "javascript:alert(1)", "/" + "a".repeat(200)]) expect(okLink(bad)).toBe(false);
  });
});

describe("expiry day", () => {
  it("is the end of the day in Tehran", () => {
    expect(endOfTehranDay("2027-01-10")?.toISOString()).toBe("2027-01-10T20:29:59.000Z");
  });
  it("refuses what is not a date", () => {
    expect(endOfTehranDay("2027-02-31")).toBeNull(); expect(endOfTehranDay("2027-1-1")).toBeNull(); expect(endOfTehranDay("soon")).toBeNull();
  });
});
