import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseFunds, parseBonds, bondMaturity, bondCoupon, ytm, parseShareholders, parseIndices, parseIndexIntraday, parseInstrumentInfo, parseTrades, largeTrades, fundKind, parseAdjust, applyAdjust, parseShareChanges } from "../lib/tse/extra";
import { extractDatasource, sheetGrid, keyFigures, monthlySales, dcf, type Datasource } from "../lib/tse/fundamental";
import { queueSeries, queueSpeed, bookEvents, type Snap } from "../lib/tse/intraday";
import { binomial, bs, shortMargin } from "../lib/options/bs";
import { conditionMet, type AlertRow } from "../lib/alerts/eval";
import { tseMetrics, matches } from "../lib/screener/eval";
import { findInstrument, tseNames, tseCode } from "../lib/market/instruments";

const J = (f: string) => JSON.parse(readFileSync(`data/tse-sample/${f}`, "utf8"));

describe("funds and bonds", () => {
  const mw = J("marketwatch-funds-bonds.json");
  it("computes fund bubble from NAV", () => {
    const f = parseFunds(mw); const chtr = f.find((x) => x.symbol === "چتر")!;
    expect(chtr.close).toBe(3638.2); expect(chtr.nav).toBe(3500.9);
    expect(chtr.bubble!).toBeCloseTo((3638.2 / 3500.9 - 1) * 100, 6);
    expect(f.find((x) => x.symbol === "امین شهر")!.bubble).toBeNull(); // no NAV published
  });
  it("classifies funds by name", () => {
    expect(fundKind("صندوق س.اهرمی کاریزما", 305)).toBe("leveraged");
    expect(fundKind("صندوق س شكوه بامداد زاگرس-ثابت", 305)).toBe("fixed");
    expect(fundKind("صندوق س. كالاي پاسارگاد", 380)).toBe("commodity");
  });
  it("reads maturity and coupon from bond names", () => {
    expect(bondMaturity("مرابحه عام دولت310-ش.خ080807")).toEqual({ y: 1408, m: 8, d: 7 });
    expect(bondMaturity("مرابحه كلور-آواي زاگرس14080208")).toEqual({ y: 1408, m: 2, d: 8 });
    expect(bondMaturity("مشاركت ش مشهد072-3ماهه23%")).toBeNull();
    expect(bondCoupon("مشاركت ش قم0612-3 ماهه 20.5%")).toEqual({ months: 3, pct: 20.5 });
    const b = parseBonds(mw); expect(b.length).toBeGreaterThan(100);
    // no yield is invented when the coupon is unknown
    expect(b.filter((x) => x.ytm != null && x.couponPct == null)).toHaveLength(0);
  });
  it("yield to maturity", () => {
    expect(ytm(80_000, 100_000, 365)!).toBeCloseTo(25, 6);            // zero coupon, one year
    expect(ytm(100_000, 100_000, 365 * 2, { months: 12, pct: 20 })!).toBeCloseTo(20, 3); // at par → coupon
    const q = ytm(100_000, 100_000, 365 * 3, { months: 3, pct: 23 })!; expect(q).toBeCloseTo((Math.pow(1 + 0.23 / 4, 4) - 1) * 100, 1); // quarterly compounding
    expect(ytm(0, 100_000, 100)).toBeNull();
  });
});

describe("tsetmc extras", () => {
  it("shareholders, indices, instrument info", () => {
    const h = parseShareholders(J("shareholders-46348559193224090.json")); expect(h[0].pct).toBeCloseTo(16.709); expect(h[0].name).toContain("سازمان توسعه");
    const ix = parseIndices(J("indices.json")); const tot = ix.find((i) => i.name === "شاخص کل")!; expect(tot.value).toBeGreaterThan(1e6);
    expect(ix.find((i) => i.name === "فلزات اساسی")).toBeTruthy(); // "27-فلزات اساسي" → number stripped, ي normalised
    const d = parseIndexIntraday(J("index-overall.json")); expect(d.length).toBeGreaterThan(50); expect(d[0].t).toBeLessThan(d[d.length - 1].t);
    const inf = parseInstrumentInfo(J("instrument-46348559193224090.json")); expect(inf.totalShares).toBe(1_935_000_000_000); expect(inf.maxYear).toBe(630);
  });
  it("trades and large trades", () => {
    const t = parseTrades({ trade: [{ nTran: 1, hEven: 90012, qTitTran: 100, pTran: 6000, canceled: 0 }, { nTran: 2, hEven: 90100, qTitTran: 100, pTran: 6010, canceled: 0 },
      { nTran: 3, hEven: 91500, qTitTran: 5000, pTran: 6020, canceled: 0 }, { nTran: 4, hEven: 91501, qTitTran: 9999, pTran: 6020, canceled: 1 }] });
    expect(t[0].n).toBe(4); expect(t[3].time).toBe("09:00:12"); expect(t[0].price).toBe(602);
    expect(largeTrades(t, 2).map((x) => x.n)).toEqual([3]); // canceled excluded from both average and result
  });
});

describe("codal statements", () => {
  const inc = J("codal-fs-income.json") as Datasource, bal = J("codal-fs-balance.json") as Datasource, cf = J("codal-fs-cashflow.json") as Datasource;
  it("builds grids and key figures", () => {
    const st = { title: "", period: "1405/06/31", months: 6, audited: false, income: sheetGrid(inc, /^IncomeStatement$/), balance: sheetGrid(bal, /^BalanceSheet$/), cashflow: sheetGrid(cf, /^CashFlow$/) };
    expect(st.income!.rows[0].label).toBe("عملیات در حال تداوم:");
    const k = keyFigures(st, 600, 1_935_000_000_000);
    expect(k.revenue).toBe(2509422184 * 1e5); expect(k.netProfit).toBe(591629286 * 1e5); expect(k.operatingProfit).toBe(679984579 * 1e5);
    expect(k.eps).toBeCloseTo(30.8); expect(k.grossMargin!).toBeCloseTo(29.88, 1);
    // P/E: cap 600 × 1.935e12 = 1.161e15 toman; annual net 2 × 5.916e13
    expect(k.pe!).toBeCloseTo(1.161e15 / (2 * 591629286 * 1e5), 6);
    expect(k.operatingCashFlow).not.toBeNull(); expect(k.equity).not.toBeNull();
  });
  it("monthly sales from ن-۳۰", () => {
    const m = monthlySales(J("codal-monthly-0.json"))!;
    expect(m.period).toBe("1405/08/30"); expect(m.sales).toBe(696291462); expect(m.ytd).toBe(3934013896); expect(m.ytdLastYear).toBe(2207746636);
  });
  it("extracts only the datasource literal", () => {
    expect(extractDatasource('<script>var datasource = {"sheets":[]};</script>')).toEqual({ sheets: [] });
    expect(extractDatasource('<script>var datasource = {"sheets":[] , x: alert(1)};</script>')).toBeNull();
    expect(extractDatasource("<html>nothing</html>")).toBeNull();
    expect(extractDatasource('var datasource = {"a":1};')).toBeNull(); // no sheets
  });
  it("dcf", () => {
    // no growth, r=10% → perpetuity 100/0.1 = 1000
    expect(dcf(100, 0, 5, 0, 10)!).toBeCloseTo(1000, 6);
    expect(dcf(100, 10, 5, 12, 10)).toBeNull();
  });
});

describe("order-book behaviour", () => {
  const lv = (bq: number, b: number, a: number, aq: number) => [bq, 1, b, a, 1, aq] as [number, number, number, number, number, number];
  const snaps: Snap[] = [
    { t: 0, last: 100, volume: 0, levels: [lv(1000, 105, 0, 0), lv(100, 104, 0, 0)] },
    { t: 60, last: 105, volume: 100, levels: [lv(1500, 105, 0, 0), lv(100, 104, 0, 0)] },
    { t: 120, last: 105, volume: 200, levels: [lv(600, 105, 0, 0), lv(100, 104, 0, 0)] },
    { t: 180, last: 105, volume: 200, levels: [lv(600, 105, 0, 0), lv(5000, 104, 0, 0)] },
  ];
  it("queue series and speed", () => {
    const q = queueSeries(snaps, 105, 95); expect(q.map((x) => x.v)).toEqual([1000, 1500, 600, 600]);
    expect(queueSpeed(q, 2)).toBeCloseTo((600 - 1500) / 2); // last 2 minutes
  });
  it("large orders and withdrawn volume", () => {
    const ev = bookEvents(snaps, 5, 1);
    expect(ev.some((e) => e.kind === "removed" && e.qty === 800 && e.t === 120)).toBe(true); // 1500 → 600 with 100 traded
    expect(ev.some((e) => e.kind === "large_order" && e.price === 104 && e.qty === 4900)).toBe(true);
  });
});

describe("options extras", () => {
  it("binomial converges to Black-Scholes and matches Hull's American put", () => {
    const i = { S: 42, K: 40, T: 0.5, r: 0.1, sigma: 0.2, kind: "call" as const };
    expect(binomial(i, 500)).toBeCloseTo(bs(i).price, 2);
    expect(binomial({ S: 50, K: 50, T: 5 / 12, r: 0.1, sigma: 0.4, kind: "put" }, 5, true)).toBeCloseTo(4.49, 2); // Hull Ex. 21.1
  });
  it("short margin", () => {
    expect(shortMargin("call", 1000, 1200, 0.2, 0.1, 0)).toBe(120);  // max(200−200, 120)
    expect(shortMargin("call", 1000, 900, 0.2, 0.1, 0)).toBe(200);   // ITM: A·S
    expect(shortMargin("put", 1000, 800, 0.2, 0.1, 10)).toBe(80);    // max(200−200, 80) → 80
    expect(shortMargin("call", 1000, 1050, 0.2, 0.1, 100)).toBe(200); // 150 rounded up to 200
  });
});

describe("TSE alerts and screener", () => {
  const a = (kind: AlertRow["kind"], value = 0): AlertRow => ({ kind, value, repeat: false, cooldownSec: 60, expiresAt: null, lastFiredAt: null, lastPrice: null });
  it("queue and money-flow alerts", () => {
    expect(conditionMet(a("queue_buy"), { price: 1, changePct: 5, queue: "buy" })).toBe(true);
    expect(conditionMet(a("queue_buy"), { price: 1, changePct: 5, queue: null })).toBe(false);
    expect(conditionMet(a("inflow_above", 5), { price: 1, changePct: 0, netIndividual: 6e9 })).toBe(true);
    expect(conditionMet(a("outflow_above", 5), { price: 1, changePct: 0, netIndividual: -4e9 })).toBe(false);
    expect(conditionMet(a("outflow_above", 5), { price: 1, changePct: 0 })).toBe(false);
  });
  it("screener metrics from the snapshot", () => {
    const m = tseMetrics({ close: 600, closePct: 2, pe: 5, value: 20e9, netIndividual: 6e9, buyerPower: 1.8, individualBuyShare: 70, queue: "buy" });
    expect(matches({ op: "and", items: [{ metric: "netInflowB", op: ">", value: 5 }, { metric: "buyerPower", op: ">", value: 1.5 }, { metric: "queue", op: ">", value: 0 }] }, m)).toBe(true);
  });
  it("any stock is addressable as TSE_<code>", () => {
    expect(findInstrument("TSE_46348559193224090")!.symbol).toBe("FOOLAD"); // curated one wins
    tseNames.set("123456789", "تست — شرکت تست");
    const i = findInstrument("tse_123456789")!; expect(i.symbol).toBe("TSE_123456789"); expect(i.nameFa).toBe("تست — شرکت تست");
    expect(tseCode("TSE_123456789")).toBe("123456789"); expect(findInstrument("TSE_12")).toBeUndefined();
  });
});

describe("price adjustment", () => {
  // values as returned for فولاد on 2026-12-19 (GetPriceAdjustList / GetInstrumentShareChange)
  const adj = parseAdjust({ priceAdjust: [{ dEven: 20260803, pClosing: 2549, pClosingNotAdjusted: 2604 }, { dEven: 20250804, pClosing: 2580, pClosingNotAdjusted: 2860 }] });
  const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 1000;
  const bar = (t: number, c: number) => ({ t, o: c, h: c, l: c, c, v: 1000 });
  it("scales bars before each event; later bars untouched", () => {
    const out = applyAdjust([bar(day(2025, 1, 1), 3000), bar(day(2026, 1, 1), 2700), bar(day(2026, 8, 3), 2560), bar(day(2026, 12, 1), 6000)], adj);
    expect(out[0].c).toBeCloseTo(3000 * (2549 / 2604) * (2580 / 2860), 6); // before both events
    expect(out[1].c).toBeCloseTo(2700 * (2549 / 2604), 6);                 // between them
    expect(out[2].c).toBe(2560); expect(out[3].c).toBe(6000);              // on/after the last event
    expect(out[1].v).toBeCloseTo(1000 / (2549 / 2604), 6);
  });
  it("capital changes", () => {
    const c = parseShareChanges({ instrumentShareChange: [{ dEven: 20250312, numberOfShareNew: 1.5e12, numberOfShareOld: 1.08e12 }, { dEven: 20260330, numberOfShareNew: 1.935e12, numberOfShareOld: 1.5e12 }] });
    expect(c[0].date).toBe("2026-03-30"); expect(c[0].pct).toBeCloseTo(29, 6);
  });
});
