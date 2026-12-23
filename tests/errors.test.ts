import { describe, it, expect } from "vitest";
import { DataError, whyOf, whyFa, type Why } from "@/lib/market/errors";
describe("why a price is missing", () => {
  it("tells apart unreachable, refused, empty and broken", () => {
    expect(whyOf(new DOMException("The operation was aborted due to timeout", "TimeoutError"))).toBe("down");
    expect(whyOf(new TypeError("fetch failed"))).toBe("down"); expect(whyOf(new Error("tsetmc 502"))).toBe("down");
    expect(whyOf(new Error("nobitex 403"))).toBe("refused"); expect(whyOf(new Error("empty"))).toBe("empty"); expect(whyOf(new Error("Unexpected token <"))).toBe("other");
  });
  it("is Persian, without provider names or technical words, and keeps the cause apart", () => {
    for (const w of ["down", "refused", "empty", "timeframe", "unknown", "other"] as Why[]) for (const ex of [true, false]) expect(whyFa(w, ex)).not.toMatch(/[a-z]/i);
    const e = new DataError("down", true, "tsetmc: timeout"); expect(e.message).toBe(whyFa("down", true)); expect(e.cause).toBe("tsetmc: timeout");
  });
});
