import { describe, it, expect } from "vitest";
import { splitSymbol } from "@/lib/symbols/split";
import { oscillators, movingAverages, summarize, labelOf, perf, seasonals, keyStats } from "@/lib/symbols/analysis";
import { dmBody, strangerCap, pair } from "@/lib/social/dm";
import type { Candle } from "@/lib/market/types";

const day = 86400;
const series = (n: number, f: (i: number) => number): Candle[] => Array.from({ length: n }, (_, i) => { const c = f(i); return { t: Date.UTC(2023, 0, 1) / 1000 + i * day, o: c * 0.995, h: c * 1.01, l: c * 0.99, c, v: 1000 + i }; });

describe("symbol icons", () => {
  it("splits base and quote", () => {
    expect(splitSymbol("BTCUSDT")).toEqual(["BTC", "USDT"]); expect(splitSymbol("USDIRT")).toEqual(["USD", "IRT"]);
    expect(splitSymbol("XAUUSD")).toEqual(["XAU", "USD"]); expect(splitSymbol("SEKKEH")).toEqual(["SEKKEH", null]); expect(splitSymbol("TSE_123456")).toEqual(["TSE_123456", null]);
  });
});
describe("symbol analysis", () => {
  it("a steady uptrend reads bullish on moving averages", () => {
    const c = series(300, (i) => 100 + i); const m = summarize(movingAverages(c));
    expect(m.buy).toBe(12); expect(m.label).toBe("صعودی قوی");
    expect(oscillators(c).length).toBe(8);
  });
  it("labels by score", () => { expect(labelOf(0)).toBe("خنثی"); expect(labelOf(-0.3)).toBe("نزولی"); expect(labelOf(0.8)).toBe("صعودی قوی"); });
  it("performance over days", () => { const c = series(40, (i) => 100 + i); expect(perf(c, 7)).toBeCloseTo(((139 - 132) / 132) * 100, 6); expect(perf(c, 400)).toBeNull(); });
  it("seasonals average months across years and skip the partial first month", () => {
    const s = seasonals(series(800, (i) => 100 * Math.pow(1.001, i)));
    expect(s.years.length).toBe(3); expect(s.years[s.years.length - 1].months[0]).toBeNull();
    expect(s.avg[5].avg).toBeGreaterThan(0); expect(s.avg[5].up).toBe(100);
  });
  it("key stats 52-week range", () => { const k = keyStats(series(400, (i) => 100 + i)); expect(k.high52).toBeCloseTo(499 * 1.01, 6); expect(k.low52).toBeGreaterThan(100); });
});
describe("direct messages", () => {
  it("refuses outside links, phone numbers and empty text", () => {
    expect(dmBody("سلام").ok).toBe(true); expect(dmBody("ببین https://evil.example.com").ok).toBe(false);
    expect(dmBody("زنگ بزن 09121234567").ok).toBe(false); expect(dmBody("   ").ok).toBe(false);
    expect(dmBody("کدال https://codal.ir/x").ok).toBe(true);
  });
  it("new accounts get fewer stranger threads; pairs are ordered", () => { expect(strangerCap(5, 2)).toBe(2); expect(strangerCap(5, 30)).toBe(5); expect(pair(9, 3)).toEqual([3, 9]); });
});
import { parseFeed, tagSymbols } from "@/lib/news/rss";
describe("news feeds", () => {
  it("parses RSS and Atom, strips markup and refuses non-http links", () => {
    const rss = `<rss><channel><item><title><![CDATA[رشد <b>فولاد</b> &amp; دلار]]></title><link>https://x.ir/1</link><description>&lt;p&gt;متن&lt;/p&gt;</description><pubDate>Mon, 01 Dec 2025 10:00:00 GMT</pubDate></item>
      <item><title>بد</title><link>javascript:alert(1)</link></item></channel></rss>`;
    const a = parseFeed(rss); expect(a.length).toBe(1); expect(a[0].title).toBe("رشد فولاد & دلار"); expect(a[0].summary).toBe("متن"); expect(a[0].published.getUTCFullYear()).toBe(2025);
    const atom = `<feed><entry><title>سکه</title><link href="https://y.ir/2"/><updated>2025-11-01T00:00:00Z</updated></entry></feed>`;
    expect(parseFeed(atom)[0].link).toBe("https://y.ir/2");
  });
  it("tags curated keywords and Tehran tickers", () => {
    const t = new Map([["فولاد", "TSE_1"], ["خودرو", "TSE_2"]]);
    expect(tagSymbols("رشد فولاد و افت دلار", t).sort()).toEqual(["TSE_1", "USDIRT"].sort());
    expect(tagSymbols("قیمت سکه امامی", t)).toContain("SEKKEH");
  });
});
import { resolve, reply, HELP } from "@/lib/bots/commands";
describe("bot commands", () => {
  it("resolves Persian names, aliases and tickers", () => {
    expect(resolve("دلار")).toBe("USDIRT"); expect(resolve("/price BTC")).toBe("BTCUSDT"); expect(resolve("eth")).toBe("ETHUSDT");
    expect(resolve("/chart@namagar_bot سکه")).toBe("SEKKEH"); expect(resolve("زززتست", [{ symbol: "TSE_1", name: "زززتست" }])).toBe("TSE_1"); expect(resolve("نمادنامعلوم")).toBeNull();
  });
  it("help and unknown replies need no network", async () => { expect(await reply("/start")).toBe(HELP); expect(await reply("xyzxyz")).toContain("پیدا نکردم"); expect(await reply("/chart طلا")).toContain("/chart/GERAM18"); });
});
import { correlation, dailyReturns, anomalies, coach, similar } from "@/lib/ai/insights";
describe("insights", () => {
  it("correlation of a series with itself and its mirror", () => {
    const a = series(120, (i) => 100 + 10 * Math.sin(i / 5) + i * 0.1); const b = series(120, (i) => 100 - 10 * Math.sin(i / 5) - i * 0.1);
    expect(correlation(dailyReturns(a), dailyReturns(a))).toBeCloseTo(1, 6); expect(correlation(dailyReturns(a), dailyReturns(b))!).toBeLessThan(-0.9);
    expect(correlation(dailyReturns(a.slice(0, 20)), dailyReturns(a.slice(0, 20)))).toBeNull();
    expect(similar(a, [{ symbol: "B", candles: b }, { symbol: "A", candles: a }])[0].symbol).toBe("A");
  });
  it("flags a volume spike and a big move on the last bar only", () => {
    const c = series(80, (i) => 100 + Math.sin(i) * 0.5); expect(anomalies(c)).toEqual([]);
    c[c.length - 1] = { ...c[c.length - 1], c: 112, h: 113, v: 50_000 }; const k = anomalies(c).map((f) => f.kind);
    expect(k).toContain("volume"); expect(k).toContain("move");
  });
  it("coach spots holding losers longer and a below break-even win rate", () => {
    const g = { key: "x", n: 1, win: 0, pnl: 0, avgPct: 0 };
    const n = coach({ n: 30, winRate: 40, avgWinPct: 5, avgLossPct: -6, profitFactor: 0.8, avgDaysWin: 3, avgDaysLoss: 12, byStrategy: [g], byTag: [], byWeekday: [], byHour: [], byHolding: [] });
    expect(n.filter((x) => x.tone === "warn").length).toBe(3); expect(n.some((x) => x.text.includes("نگه‌داشتن زیان"))).toBe(true);
  });
});
import { slicesOf, preview, feeInfo } from "@/lib/trade/fees";
describe("trade extras", () => {
  it("splits totals into slices that add up", () => {
    expect(slicesOf(10, 3, true)).toEqual([4, 3, 3]); expect(slicesOf(0.003, 3, false).reduce((a, b) => a + b, 0)).toBeCloseTo(0.003, 10);
    const s = slicesOf(1, 7, false); expect(s.length).toBe(7); expect(s.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });
  it("fee preview: buyers pay value plus fee, sellers receive value minus fee", () => {
    const f = feeInfo("tse-broker"); expect(preview("buy", 100, 1000, f).net).toBeCloseTo(100371.2, 6); expect(preview("sell", 100, 1000, f).net).toBeCloseTo(99120, 6);
  });
});
import { position } from "@/lib/trade/position";
describe("position lines", () => {
  it("average cost after partial sells; flat after selling all", () => {
    const o = (side: "buy" | "sell", q: number, p: number, d: number) => ({ symbol: "BTCUSDT", side, type: "market", status: "filled", qty: q, price: null, filled_qty: q, avg_price: p, created_at: new Date(2025, 0, d).toISOString() });
    expect(position([o("buy", 1, 100, 1), o("buy", 1, 200, 2), o("sell", 1, 300, 3)], "BTCUSDT")).toEqual({ qty: 1, avg: 150 });
    expect(position([o("buy", 1, 100, 1), o("sell", 1, 120, 2)], "BTCUSDT")).toBeNull(); expect(position([o("buy", 1, 100, 1)], "ETHUSDT")).toBeNull();
  });
});
