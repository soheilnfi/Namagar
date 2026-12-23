import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { okLabel } from "@/components/ui/dialogText";
describe("our own dialogs", () => {
  it("the button names the action and marks destructive ones", () => {
    expect(okLabel("این معامله حذف شود؟")).toEqual({ ok: "حذف", danger: true });
    expect(okLabel("همه‌ی سفارش‌های باز و شرطی لغو و معاملات خودکار متوقف شود؟").ok).toBe("متوقف شود");
    expect(okLabel("الگوریتم پایان یابد؟ (موقعیت باز بسته نمی‌شود)").ok).toBe("پایان یابد");
    expect(okLabel("شماره حذف شود؟ ورود با پیامک دیگر کار نمی‌کند.").ok).toBe("حذف");
    expect(okLabel("نقش به «ناظر» تغییر کند؟")).toEqual({ ok: "تغییر کند", danger: false }); expect(okLabel("ادامه می‌دهید؟")).toEqual({ ok: "بله", danger: false });
  });
  it("no component goes back to the browser's prompt, confirm or alert", () => {
    const files = ["components", "app"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx")).map((f) => `${d}/${f}`));
    expect(files.length).toBeGreaterThan(50);
    for (const f of files) expect(readFileSync(f, "utf8").match(/(?<![\w.])(?:window\.)?(?:prompt|confirm|alert)\((?!شرط)/g), f).toBeNull();
  });
});
