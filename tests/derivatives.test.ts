import { describe, it, expect } from "vitest";
import { cvd, fundingYearly, liqOf, parseFlow, parseFunding, parseOi, parsePremium, parseRatio, parseTaker, periodOf } from "../lib/market/derivatives";

describe("crypto derivatives", () => {
  it("maps chart timeframes to the periods the exchange publishes", () => {
    expect(periodOf("1m")).toBe("5m"); expect(periodOf("15m")).toBe("15m"); expect(periodOf("4h")).toBe("4h"); expect(periodOf("1D")).toBe("1d"); expect(periodOf("1W")).toBe("1d");
  });
  it("reads open interest, ratios and funding into seconds and plain numbers", () => {
    expect(parseOi([{ sumOpenInterest: "100.5", sumOpenInterestValue: "4500000", timestamp: 1_700_000_000_000 }])).toEqual([{ t: 1_700_000_000, oi: 100.5, usd: 4_500_000 }]);
    expect(parseRatio([{ longShortRatio: "1.5", longAccount: "0.6", timestamp: 1_700_000_000_000 }])[0]).toEqual({ t: 1_700_000_000, ratio: 1.5, long: 60 });
    expect(parseTaker([{ buySellRatio: "0.9", buyVol: "90", sellVol: "100", timestamp: 1_700_000_000_000 }])[0]).toMatchObject({ ratio: 0.9, buy: 90, sell: 100 });
    // funding is stamped a few milliseconds late: it snaps to the minute so it lines up with bars
    const f = parseFunding([{ fundingTime: 1_700_006_400_003, fundingRate: "0.0001" }])[0]; expect(f.t).toBe(1_700_006_400); expect(f.pct).toBeCloseTo(0.01, 10);
  });
  it("premium: basis of the futures price over the index, funding in percent", () => {
    const p = parsePremium({ markPrice: "101", indexPrice: "100", lastFundingRate: "0.0001", nextFundingTime: 1_700_000_000_000 });
    expect(p.basisPct).toBeCloseTo(1, 10); expect(p.fundingPct).toBeCloseTo(0.01, 10); expect(p.nextFunding).toBe(1_700_000_000);
    expect(fundingYearly(0.01)).toBeCloseTo(10.95, 10);
  });
  it("delta is aggressive buying minus aggressive selling, CVD its running sum", () => {
    const bars = parseFlow([[1_700_000_000_000, "1", "2", "0.5", "1.5", "10", 0, "15", 5, "7", "10"], [1_700_000_060_000, "1.5", "2", "1", "1", "8", 0, "9", 4, "2", "2"]]);
    expect(bars[0]).toMatchObject({ t: 1_700_000_000, v: 10, buy: 7 });
    const { delta, cum } = cvd(bars); expect(delta).toEqual([4, -4]); expect(cum).toEqual([4, 0]);
  });
  it("a forced SELL closes a long; orders fall into five-minute buckets", () => {
    const a = liqOf({ o: { s: "BTCUSDT", S: "SELL", q: "2", z: "2", ap: "50000", p: "49900", T: 1_700_000_123_000 } });
    expect(a).toMatchObject({ symbol: "BTCUSDT", side: "long", usd: 100_000 }); expect(a!.t % 300).toBe(0); expect(a!.t).toBeLessThanOrEqual(1_700_000_123);
    expect(liqOf({ o: { s: "ETHUSDT", S: "BUY", q: "1", p: "2000", T: 1_700_000_000_000 } })).toMatchObject({ side: "short", usd: 2000 });
  });
});
