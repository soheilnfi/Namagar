import { describe, it, expect } from "vitest";
import { aggregate } from "../lib/market/providers/nobitex";
import { TIMEFRAMES, TF_SECONDS, tfAvailable } from "../lib/market/types";

const day = (iso: string, c: number) => ({ t: Date.parse(iso) / 1000, o: c, h: c + 1, l: c - 1, c, v: 1 });

describe("timeframes", () => {
  it("every timeframe has a length, in ascending order", () => {
    for (let i = 1; i < TIMEFRAMES.length; i++) expect(TF_SECONDS[TIMEFRAMES[i]]).toBeGreaterThan(TF_SECONDS[TIMEFRAMES[i - 1]]);
  });
  it("months are calendar months", () => {
    const m = aggregate([day("2026-01-30T00:00:00Z", 1), day("2026-01-31T00:00:00Z", 2), day("2026-02-01T00:00:00Z", 3), day("2026-02-28T00:00:00Z", 4), day("2026-03-01T00:00:00Z", 5)], TF_SECONDS["1M"]);
    expect(m.map((k) => new Date(k.t * 1000).toISOString().slice(0, 10))).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
    expect(m[0]).toMatchObject({ o: 1, c: 2, h: 3, l: 0, v: 2 });
  });
  it("2h bars come from 1h bars", () => {
    const h = [0, 1, 2, 3].map((i) => ({ t: 7200 * 100 + 3600 * i, o: i, h: i, l: i, c: i, v: 1 }));
    expect(aggregate(h, 7200).map((k) => [k.o, k.c, k.v])).toEqual([[0, 1, 2], [2, 3, 2]]);
  });
  it("end-of-day symbols get monthly from daily, nothing intraday", () => {
    expect(tfAvailable({ timeframes: ["1D", "1W"] }, "1M")).toBe(true);
    expect(tfAvailable({ timeframes: ["1D", "1W"] }, "2h")).toBe(false);
    expect(tfAvailable({}, "3m")).toBe(true);
  });
});
