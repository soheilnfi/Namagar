import { describe, expect, it } from "vitest";
import { applyInstrumentOverrides, INSTRUMENTS, BUILTIN, findInstrument } from "../lib/market/instruments";
import { priceOf, DEFAULT_PLANS } from "../lib/billing/plans";
import { pathOff, FEATURE_PATHS } from "../lib/featurePaths";
import { csv } from "../lib/server/admin";

describe("instrument overrides", () => {
  it("renames, hides and adds symbols, then resets", () => {
    applyInstrumentOverrides([
      { symbol: "BTCUSDT", data: { nameFa: "بیت‌کوین" }, enabled: true, position: 0 },
      { symbol: "FOOLAD", data: {}, enabled: false, position: 0 },
      { symbol: "DOGEUSDT", data: { nameFa: "دوج", market: "crypto", quote: "USDT", decimals: 5, sources: [{ provider: "binance", ticker: "DOGEUSDT" }] }, enabled: true, position: 1 },
      { symbol: "BROKEN", data: { nameFa: "بی‌منبع" }, enabled: true, position: 1 },
    ]);
    expect(findInstrument("BTCUSDT")?.nameFa).toBe("بیت‌کوین");
    expect(findInstrument("FOOLAD")).toBeUndefined();
    expect(findInstrument("DOGEUSDT")?.decimals).toBe(5);
    expect(findInstrument("BROKEN")).toBeUndefined(); // a new symbol needs sources, name, market and quote
    applyInstrumentOverrides([]);
    expect(INSTRUMENTS.length).toBe(BUILTIN.length);
    expect(findInstrument("FOOLAD")?.nameFa).toContain("فولاد");
  });
});
describe("catalog pricing", () => {
  const per = [{ months: 1, fa: "", discount: 0 }, { months: 6, fa: "", discount: 0.15 }];
  it("uses whatever periods the admin set", () => {
    expect(priceOf(DEFAULT_PLANS, per, "basic", 6)).toBe(760_000);
    expect(priceOf(DEFAULT_PLANS, per, "basic", 12)).toBeNull();
    expect(priceOf([...DEFAULT_PLANS, { ...DEFAULT_PLANS[1], id: "vip", monthlyToman: 1_000_000 }], per, "vip", 1)).toBe(1_000_000);
  });
});
describe("feature paths", () => {
  it("matches the section and its sub-pages only", () => {
    expect(pathOff("/screener", FEATURE_PATHS.screener)).toBe(true);
    expect(pathOff("/api/screener/saved", FEATURE_PATHS.screener)).toBe(true);
    expect(pathOff("/screeners", FEATURE_PATHS.screener)).toBe(false);
    expect(pathOff("/charts", FEATURE_PATHS.chart)).toBe(false);
  });
});
describe("csv export", () => {
  it("quotes, adds a BOM and defuses spreadsheet formulas", async () => {
    const b = new Uint8Array(await csv("x", [{ a: 'he said "hi"', b: "=HYPERLINK(1)", c: 5 }]).arrayBuffer());
    expect([...b.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const t = new TextDecoder().decode(b);
    expect(t).toContain('"he said ""hi"""');
    expect(t).toContain(`"'=HYPERLINK(1)"`);
  });
});
