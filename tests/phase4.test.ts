import { describe, it, expect } from "vitest";
import { scan, handleError, postLimits } from "../lib/social/moderation";
import { resolve, levelsError, wilson, ideaReturn } from "../lib/social/outcome";

const bar = (t: number, o: number, h: number, l: number, c: number) => ({ t, o, h, l, c, v: 1 });

describe("content filter", () => {
  it("blocks channel invitations, phone numbers and promised profit", () => {
    expect(scan("برای سیگنال عضو کانال تلگرام ما شوید").action).toBe("block");
    expect(scan("join t.me/abc_def for vip").action).toBe("block");
    expect(scan("شماره ۰۹۱۲۱۲۳۴۵۶۷ پیام بدید").action).toBe("block");
    expect(scan("سود تضمینی ماهانه").action).toBe("block");
  });
  it("sends buy/sell instructions and outside links to review, allows normal analysis", () => {
    expect(scan("حتما بخرید قبل از اینکه دیر شود").action).toBe("review");
    expect(scan("منبع: https://example.com/x").flags).toContain("link");
    expect(scan("گزارش در https://codal.ir/report").action).toBe("allow");
    expect(scan("قیمت بالای میانگین ۵۰ روزه است و حجم رو به افزایش است.").action).toBe("allow");
  });
  it("reserves staff-like handles and look-alikes of verified ones", () => {
    expect(handleError("ab")).toMatch(/۳ تا ۲۰/);
    expect(handleError("namagar_team")).toMatch(/رزرو/);
    expect(handleError("adm1n")).toMatch(/رزرو/);
    expect(handleError("ali_trader1", ["ali_trader"])).toMatch(/تأییدشده/);
    expect(handleError("sara_fx", ["ali_trader"])).toBeNull();
  });
  it("gives new accounts tighter limits", () => { expect(postLimits(1).ideasPerDay).toBeLessThan(postLimits(30).ideasPerDay); });
});

describe("idea outcomes", () => {
  const c = [bar(100, 100, 101, 99, 100), bar(200, 100, 106, 99, 105), bar(300, 105, 111, 104, 110), bar(400, 110, 112, 90, 95)];
  it("long hits target", () => expect(resolve("long", 100, 110, 95, 100, 1000, c, 500)).toEqual({ status: "target", at: 300, price: 110 }));
  it("long hits stop first", () => expect(resolve("long", 100, 120, 99.5, 100, 1000, c, 500)).toEqual({ status: "stop", at: 100, price: 99.5 }));
  it("same bar touching both counts as stop", () => expect(resolve("long", 100, 111.5, 91, 100, 1000, c, 500).status).toBe("stop"));
  it("short", () => expect(resolve("short", 110, 92, 115, 300, 1000, c, 500)).toEqual({ status: "target", at: 400, price: 92 }));
  it("ignores bars before publish and expires at horizon", () => {
    expect(resolve("long", 100, 200, 50, 250, 350, c, 500)).toEqual({ status: "expired", at: 350, price: 110 });
    expect(resolve("long", 100, 200, 50, 250, 10_000, c, 500).status).toBe("open");
  });
  it("level checks", () => {
    expect(levelsError("long", 100, 110, 95)).toBeNull();
    expect(levelsError("long", 100, 90, 95)).toMatch(/صعودی/);
    expect(levelsError("short", 100, 90, 105)).toBeNull();
    expect(levelsError("neutral", 100, null, null)).toBeNull();
    expect(levelsError("long", 100, 5000, 95)).toMatch(/غیرعادی/);
  });
  it("ranking favours larger samples", () => { expect(wilson(9, 10)).toBeGreaterThan(wilson(2, 2)); expect(wilson(0, 0)).toBe(0); });
  it("direction-aware return", () => { expect(ideaReturn("short", 100, 90)).toBeCloseTo(11.11, 1); expect(ideaReturn("long", 100, 90)).toBeCloseTo(-10); });
});
