import { describe, it, expect } from "vitest";
import { LiveBar } from "@/lib/server/live";

const T0 = 1_800_000_000_000; const k = (o: object = {}) => ({ t: T0, T: T0 + 59_999, L: 100, o: "10", h: "12", l: "9", c: "11", v: "5", ...o });
describe("live bar from trades and bar messages", () => {
  it("a trade moves the close and stretches the high and low", () => {
    const b = new LiveBar(); b.onBar(k());
    expect(b.onTrade({ p: "13", l: 101, T: T0 + 10 })).toEqual({ t: T0 / 1000, o: 10, h: 13, l: 9, c: 13, v: 5 });
    expect(b.onTrade({ p: "8", l: 102, T: T0 + 20 })).toMatchObject({ h: 13, l: 8, c: 8 });
  });
  it("skips trades that are old, repeat the price, or belong to another bar", () => {
    const b = new LiveBar(); expect(b.onTrade({ p: "13", l: 1, T: T0 })).toBeNull(); b.onBar(k());
    expect(b.onTrade({ p: "13", l: 100, T: T0 + 10 })).toBeNull(); expect(b.onTrade({ p: "11", l: 101, T: T0 + 10 })).toBeNull(); expect(b.onTrade({ p: "13", l: 102, T: T0 + 60_000 })).toBeNull();
  });
  it("a late bar message does not pull the price back; a newer one wins", () => {
    const b = new LiveBar(); b.onBar(k()); b.onTrade({ p: "13", l: 105, T: T0 + 10 });
    expect(b.onBar(k({ L: 103, v: "6" }))).toMatchObject({ c: 13, h: 13, v: 6 }); expect(b.onBar(k({ L: 110, c: "10.5", h: "13" }))).toMatchObject({ c: 10.5, h: 13 });
    expect(b.onBar(k({ t: T0 + 60_000, T: T0 + 119_999, L: 111, o: "10", c: "10", h: "10", l: "10" }))).toMatchObject({ t: T0 / 1000 + 60, c: 10, h: 10 });
  });
});
