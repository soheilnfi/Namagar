import { describe, it, expect } from "vitest";
import { claimRetry, isBackup, markDown, markUp, orderSources, unreachable } from "@/lib/market/failover";
import { parseNobitex } from "@/lib/market/providers/nobitex";
import { findInstrument } from "@/lib/market/instruments";

const src = [{ provider: "binance", ticker: "X" }, { provider: "nobitex", ticker: "X" }, { provider: "wallex", ticker: "X" }];
const ids = (now: number) => orderSources(src, now).map((s) => s.provider);
describe("source failover", () => {
  it("asks an unreachable provider last, retries once after a minute, and restores it when it answers", () => {
    expect(ids(0)).toEqual(["binance", "nobitex", "wallex"]);
    markDown("binance", 0); expect(ids(1000)).toEqual(["nobitex", "wallex", "binance"]);
    expect(ids(60_001)[0]).toBe("binance");
    claimRetry("binance", 60_001); expect(ids(60_002)[0]).toBe("nobitex"); // others don't wait for the retry
    markUp("binance"); expect(ids(60_003)[0]).toBe("binance");
  });
  it("tells an unreachable provider from a missing symbol", () => {
    expect(unreachable(new TypeError("fetch failed"))).toBe(true);
    expect(unreachable(new Error("binance 451"))).toBe(true);
    expect(unreachable(new Error("binance 400"))).toBe(false);
    expect(unreachable(new Error("empty"))).toBe(false);
  });
  it("marks only global symbols priced by a domestic exchange", () => {
    expect(isBackup(findInstrument("BTCUSDT")!.sources, "nobitex")).toBe(true);
    expect(isBackup(findInstrument("BTCUSDT")!.sources, "binance")).toBe(false);
    expect(isBackup(findInstrument("BTCIRT")!.sources, "wallex")).toBe(false);
  });
  it("reads Nobitex tether prices as they are, rial as toman, and days at 00:00 UTC", () => {
    const j = { t: [1797971400], o: [100], h: [120], l: [90], c: [110], v: [1] };
    expect(parseNobitex(j, "BTCUSDT", true)[0]).toMatchObject({ t: 1797984000, c: 110 });
    expect(parseNobitex(j, "BTCIRT", false)[0]).toMatchObject({ t: 1797971400, c: 11 });
  });
});
