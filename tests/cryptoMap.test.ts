import { describe, it, expect } from "vitest";
import { mapStats, pickCoins, type Ticker24 } from "../lib/market/cryptoMap";

const t = (symbol: string, last: number, pct: number, vol: number, high = last * 1.05, low = last * 0.95): Ticker24 => ({ symbol, lastPrice: String(last), priceChangePercent: String(pct), quoteVolume: String(vol), highPrice: String(high), lowPrice: String(low) });
describe("crypto market map", () => {
  const rows = [t("USDCUSDT", 1.0001, 0.01, 9e9, 1.0003, 0.9999), t("BTCUSDT", 47000, 1.5, 1.5e9), t("ETHBTC", 0.03, -0.5, 400), t("ETHUSDT", 1500, -2, 6e8), t("NVDABUSDT", 139, 3.5, 3e7),
    t("NEWPEGUSDT", 0.999, 0.02, 5e7, 1.001, 0.998), t("EURUSDT", 1.08, 0.1, 4e6), t("WBTCUSDT", 46990, 1.4, 3e6), t("BTCUPUSDT", 12, 4, 2e6), t("牛来USDT", 0.1, 9, 2e6), t("DEADUSDT", 0, 0, 0), t("SUPERUSDT", 1.01, 6, 1e6), t("JUPUSDT", 0.8, 0, 5e5), t("ETH3LUSDT", 4, 7, 4e5), t("SYRUPUSDT", 0.4, 1, 1e5), t("ARBUSDT", 0.1, 2, 5e4), t("NBISBUSDT", 94, 1, 4e4)];
  it("keeps real coins only, most traded first", () => {
    const c = pickCoins(rows); expect(c.map((x) => x.base)).toEqual(["BTC", "ETH", "SUPER", "JUP", "SYRUP", "ARB"]);
    expect(c[0]).toMatchObject({ ticker: "BTCUSDT", last: 47000, pct: 1.5, quoteVol: 1.5e9 });
  });
  it("a token held at one dollar is dropped even when its name is unknown; a coin near one dollar that moves is kept", () => {
    const c = pickCoins(rows).map((x) => x.base); expect(c).not.toContain("NEWPEG"); expect(c).toContain("SUPER");
  });
  it("limits the number of tiles", () => { expect(pickCoins(rows, 2).map((x) => x.base)).toEqual(["BTC", "ETH"]); });
  it("breadth: counts, median and value-weighted change", () => {
    const s = mapStats(pickCoins(rows)); expect(s).toMatchObject({ n: 6, up: 4, down: 1 }); expect(s.medianPct).toBeCloseTo(1.25, 10);
    expect(s.weightedPct).toBeCloseTo((1.5 * 1.5e9 - 2 * 6e8 + 6 * 1e6 + 1e5 + 2 * 5e4) / (1.5e9 + 6e8 + 1e6 + 5e5 + 1e5 + 5e4), 10);
    expect(mapStats([])).toMatchObject({ n: 0, medianPct: 0, weightedPct: 0 });
  });
});
