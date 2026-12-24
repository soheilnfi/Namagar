import { describe, expect, it } from "vitest";
import { fillDays, hookStatus, maskUrl } from "../lib/admin/integrations";

describe("webhook address shown to staff", () => {
  it("keeps host and path, drops the query string and credentials", () => {
    expect(maskUrl("https://hooks.example.com/in/abc?token=SECRET&x=1")).toBe("https://hooks.example.com/in/abc?…");
    expect(maskUrl("https://user:pass@example.com:8443/h")).toBe("https://example.com:8443/h");
    expect(maskUrl("https://example.com/h")).toBe("https://example.com/h");
  });
  it("never echoes text that is not an address", () => { expect(maskUrl("not a url ?token=SECRET")).not.toContain("SECRET"); });
});

describe("daily series", () => {
  const zero = (day: string) => ({ day, n: 0 });
  it("fills missing days with zeros and ends on today", () => {
    const out = fillDays([{ day: "2026-12-22", n: 4 }, { day: "2026-12-24", n: 7 }], 4, "2026-12-24", zero);
    expect(out).toEqual([{ day: "2026-12-21", n: 0 }, { day: "2026-12-22", n: 4 }, { day: "2026-12-23", n: 0 }, { day: "2026-12-24", n: 7 }]);
  });
  it("crosses a month and a year boundary", () => {
    const out = fillDays([], 3, "2027-01-01", zero);
    expect(out.map((x) => x.day)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("ignores rows outside the window and accepts full timestamps as keys", () => {
    const out = fillDays([{ day: "2026-11-01", n: 9 }, { day: "2026-12-24T00:00:00.000Z", n: 2 }], 2, "2026-12-24", zero);
    expect(out.map((x) => x.n)).toEqual([0, 2]);
  });
});

describe("webhook last delivery", () => {
  it("splits the stored time from the result and only calls 2xx a success", () => {
    expect(hookStatus("2026-12-24T04:00:00.000Z 200")).toEqual({ at: "2026-12-24T04:00:00.000Z", text: "200", ok: true });
    expect(hookStatus("2026-12-24T04:00:00.000Z 500")?.ok).toBe(false);
    expect(hookStatus("2026-12-24T04:00:00.000Z error: TimeoutError")).toMatchObject({ text: "error: TimeoutError", ok: false });
    expect(hookStatus("2026-12-24T04:00:00.000Z blocked: private address")?.ok).toBe(false);
  });
  it("does not mistake the year for a status code, and copes with odd values", () => {
    expect(hookStatus("2026-12-24T04:00:00.000Z 301")?.ok).toBe(false);
    expect(hookStatus("200")).toEqual({ at: null, text: "200", ok: true });
    expect(hookStatus(null)).toBeNull();
  });
});
