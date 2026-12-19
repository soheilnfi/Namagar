import { describe, it, expect } from "vitest";
import { compile, run, check, ScriptError, lex } from "../lib/script/lang";
import { fromPine } from "../lib/script/pine";
import { backtest, RULES, lockedAt } from "../lib/backtest/engine";
import { runJob, combos, monteCarlo } from "../lib/backtest/validate";
import { sma as refSma, ema as refEma, rsi as refRsi } from "../lib/chart/indicators";
import type { Candle } from "../lib/market/types";

const bars = (closes: number[], start = 1_700_000_000, step = 86400): Candle[] =>
  closes.map((c, i) => ({ t: start + i * step, o: i ? closes[i - 1] : c, h: Math.max(c, i ? closes[i - 1] : c) + 1, l: Math.min(c, i ? closes[i - 1] : c) - 1, c, v: 1e6 }));
const wave = (n: number) => Array.from({ length: n }, (_, i) => 100 + 20 * Math.sin(i / 8) + i * 0.05);
const close = (r: number[]) => r.map((x) => (Number.isNaN(x) ? null : Math.round(x * 1e6) / 1e6));

describe("script language", () => {
  it("indicators match the chart's own math", () => {
    const c = bars(wave(300)); const cl = c.map((x) => x.c);
    const r = run(compile("plot(sma(close, 20))\nplot(ema(close, 12))\nplot(rsi(close, 14))\n"), c);
    expect(close(r.plots[0].values)).toEqual(close(refSma(cl, 20)));
    expect(close(r.plots[1].values)).toEqual(close(refEma(cl, 12)));
    expect(close(r.plots[2].values)).toEqual(close(refRsi(cl, 14)));
  });
  it("series history, var persistence, if/else, loops", () => {
    const c = bars([1, 2, 3, 4, 5]);
    const r = run(compile(`var n = 0
n := n + 1
d = close - close[1]
s = 0
for i = 0 to 2
    s := s + nz(close[i])
plot(n)
plot(d)
plot(s)
x = close > 3 ? 1 : 0
if x == 1
    plot(10, "ten")
else
    plot(20, "twenty")
`), c);
    expect(r.plots[0].values).toEqual([1, 2, 3, 4, 5]);
    expect(r.plots[1].values[0]).toBeNaN(); expect(r.plots[1].values[1]).toBe(1);
    expect(r.plots[2].values).toEqual([1, 3, 6, 9, 12]);
    expect(r.plots.find((p) => p.title === "ten")!.values.slice(3)).toEqual([10, 10]);
  });
  it("Persian keywords, digits and aliases", () => {
    const c = bars(wave(60));
    const r = run(compile("م = میانگین(قیمت_پایانی, ۱۰)\nاگر تقاطع_بالا(قیمت_پایانی, م)\n    خرید(\"ورود\")\nرسم(م, \"میانگین ۱۰\")\n"), c);
    expect(r.signals.length).toBeGreaterThan(0); expect(r.signals[0].label).toBe("ورود");
    expect(r.plots[0].title).toBe("میانگین ۱۰");
  });
  it("inputs can be overridden and are clamped", () => {
    const c = bars(wave(50)); const p = compile('n = input(10, "دوره", 2, 30)\nplot(sma(close, n))\n');
    expect(run(p, c).inputs).toEqual([{ title: "دوره", def: 10, min: 2, max: 30 }]);
    const r = run(p, c, { inputs: { "دوره": 500 } }); expect(Number.isNaN(r.plots[0].values[28])).toBe(true); expect(r.plots[0].values[29]).not.toBeNaN();
  });
  it("is sandboxed: no host access, bounded work", () => {
    for (const bad of ["fetch(\"x\")", "process", "globalThis", "constructor", "eval(\"1\")", "require(\"fs\")", "this"]) expect(check(bad).length).toBe(1);
    expect(() => run(compile("x = 0\nfor i = 0 to 9999\n    for j = 0 to 9999\n        x := x + 1\n"), bars([1]))).toThrow(/سقف محاسبه/);
    expect(() => lex("a".repeat(30_000))).toThrow(ScriptError);
    expect(check("x = " + "(".repeat(200) + "1" + ")".repeat(200)).length).toBe(1);
    expect(check("plot(sma(close, 5000))").length).toBe(0);
    expect(() => run(compile("plot(sma(close, 5000))"), bars([1, 2]))).toThrow(/طول دوره/);
  });
  it("labels are cleaned", () => {
    const r = run(compile('buy("<img src=x onerror=alert(1)>")'), bars([1, 2]));
    expect(r.signals[0].label).not.toMatch(/[<>]/);
  });
  it("errors point at the line", () => {
    const e = check("a = 1\nb = c + 1\n"); expect(e[0].line).toBe(2); expect(e[0].message).toMatch(/c/);
  });
  it("security aligns other symbols without look-ahead", () => {
    const c = bars([10, 11, 12, 13]); const usd = bars([100, 200, 300], c[1].t);
    const r = run(compile('plot(security("USDIRT"))'), c, { others: { USDIRT: usd } });
    expect(r.plots[0].values[0]).toBeNaN(); expect(r.plots[0].values.slice(1)).toEqual([100, 200, 300]);
  });
});

describe("pine converter", () => {
  it("translates a simple strategy", () => {
    const { code, warnings } = fromPine(`//@version=5
strategy("MA cross", overlay=true, initial_capital=1000)
fastLen = input.int(10, "Fast")
slowLen = input.int(30, title="Slow")
fast = ta.sma(close, fastLen)
slow = ta.sma(close, slowLen)
[m, s, h] = ta.macd(close, 12, 26, 9)
plot(fast, color=color.new(color.blue, 0), linewidth=2)
if ta.crossover(fast, slow)
    strategy.entry("L", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("L")
alertcondition(ta.crossover(fast, slow), title="x", message="cross up")
plotshape(true)
`);
    expect(check(code)).toEqual([]);
    expect(code).toMatch(/buy\("L"\)/); expect(code).toMatch(/exit\("L"\)/); expect(code).toMatch(/macd_signal/);
    expect(warnings.some((w) => /شکل/.test(w))).toBe(true);
    const r = run(compile(code), bars(wave(200))); expect(r.signals.length).toBeGreaterThan(2);
  });
});

describe("backtest", () => {
  const sig = (bar: number, kind: "buy" | "sell" | "exit") => ({ bar, kind, label: "" });
  it("fills at the next open with fees, no look-ahead", () => {
    const c = bars([100, 100, 110, 120, 120]); // opens: 100,100,100,110,120
    const r = backtest(c, [sig(1, "buy"), sig(3, "exit")], { capital: 1000, size: 1, rules: { ...RULES.crypto, slippage: 0, buyFee: 0, sellFee: 0, volumeCap: 0 }, periodsPerYear: 365 });
    expect(r.trades[0].entryPrice).toBe(100); expect(r.trades[0].exitPrice).toBe(120);
    expect(r.stats.finalEquity).toBeCloseTo(1200, 6);
  });
  it("TSE: long only, queue-locked bars block, T+2 settlement, whole shares", () => {
    const c: Candle[] = [{ t: 0, o: 100, h: 100, l: 100, c: 100, v: 1e6 }, { t: 86400, o: 100, h: 101, l: 99, c: 100, v: 1e6 },
      { t: 2 * 86400, o: 105, h: 105, l: 105, c: 105, v: 1e6 }, // locked at +5%: buy queue
      { t: 3 * 86400, o: 106, h: 108, l: 104, c: 107, v: 1e6 }, { t: 4 * 86400, o: 107, h: 108, l: 106, c: 107, v: 1e6 }];
    expect(lockedAt(c[2], 100, 0.05)).toBe("up");
    const r = backtest(c, [sig(1, "buy"), sig(3, "sell")], { capital: 10_000, size: 1, rules: RULES.tse, periodsPerYear: 240 });
    expect(r.stats.blocked).toBe(1);
    expect(r.trades[0].entryBar).toBe(3); expect(Number.isInteger(r.trades[0].qty)).toBe(true);
    expect(r.trades.every((t) => t.side === "long")).toBe(true);
  });
  it("volume cap gives partial fills", () => {
    const c = bars([10, 10, 10, 10]).map((x) => ({ ...x, v: 100 }));
    const r = backtest(c, [sig(0, "buy")], { capital: 1e6, size: 1, rules: { ...RULES.crypto, volumeCap: 0.1 }, periodsPerYear: 365 });
    expect(r.trades[0].qty).toBeCloseTo(10, 6); expect(r.stats.partial).toBeGreaterThan(0);
  });
  it("job: optimize, out-of-sample, Monte Carlo, warnings", () => {
    const code = 'f = input(5, "سریع")\ns = input(20, "کند")\nif crossover(sma(close, f), sma(close, s))\n    buy()\nif crossunder(sma(close, f), sma(close, s))\n    exit()\n';
    const c = bars(wave(800));
    const out = runJob({ code, symbol: "X", tf: "1D", inputs: {}, capital: 1000, size: 1, market: "crypto", mode: "optimize", monteCarlo: true,
      grid: [{ title: "سریع", from: 3, to: 9, step: 3 }, { title: "کند", from: 15, to: 30, step: 5 }] }, { candles: { X: c }, others: {} }, { maxCombos: 50, maxSteps: 2e7 });
    expect(out.optimize!.tested).toBe(12); expect(out.oos).toBeTruthy(); expect(out.monteCarlo!.runs).toBe(1000);
    expect(out.main.stats.trades).toBeGreaterThan(5);
    expect(() => combos([{ title: "a", from: 1, to: 100, step: 1 }, { title: "b", from: 1, to: 100, step: 1 }], 50)).toThrow(/سقف/);
  });
  it("job: walk-forward and portfolio", () => {
    const code = 'n = input(10, "n")\nif crossover(close, sma(close, n))\n    buy()\nif crossunder(close, sma(close, n))\n    exit()\n';
    const data = { candles: { A: bars(wave(600)), B: bars(wave(600).map((x) => x * 2)) }, others: {} };
    const wf = runJob({ code, symbol: "A", tf: "1D", inputs: {}, capital: 1000, size: 1, market: "crypto", mode: "walkforward", folds: 3, grid: [{ title: "n", from: 5, to: 25, step: 10 }] }, data, { maxCombos: 50, maxSteps: 2e7 });
    expect(wf.walkforward!.folds.length).toBe(3);
    const pf = runJob({ code, symbol: "A", tf: "1D", inputs: {}, capital: 1000, size: 1, market: "crypto", mode: "portfolio", symbols: ["A", "B"], rebalance: 20 }, data, { maxCombos: 0, maxSteps: 2e7 });
    expect(pf.portfolio!.symbols.length).toBe(2); expect(pf.portfolio!.equity.length).toBeGreaterThan(100);
  });
  it("rejects scripts without trades", () => {
    expect(() => runJob({ code: "plot(close)", symbol: "X", tf: "1D", inputs: {}, capital: 1, size: 1, market: "crypto", mode: "single" }, { candles: { X: bars([1, 2]) }, others: {} }, { maxCombos: 0, maxSteps: 1e6 })).toThrow(/سیگنال/);
  });
  it("monte carlo needs trades", () => { expect(monteCarlo([], [], 1, 1)).toBeNull(); });
});

describe("example library", () => {
  it("every example compiles and runs", async () => {
    const { EXAMPLES } = await import("../lib/script/library");
    const c = bars(wave(300));
    for (const ex of EXAMPLES) {
      expect(check(ex.code), ex.id).toEqual([]);
      const r = run(compile(ex.code), c, { others: { USDIRT: bars(wave(300).map((x) => x * 1000)) } });
      expect(r.plots.length, ex.id).toBeGreaterThan(0);
    }
  });
});

describe("paper trading rules", async () => {
  const { validate, limitFill } = await import("../lib/paper/rules");
  const tse = { price: 1000, market: "tse" as const, open: true, queue: null, min: 950, max: 1050 };
  it("TSE: whole shares, session, range, queues, no short selling", () => {
    expect(validate({ side: "buy", type: "market", qty: 1.5 }, tse, 1e9, 0)).toMatchObject({ ok: false });
    expect(validate({ side: "buy", type: "market", qty: 10 }, { ...tse, open: false }, 1e9, 0)).toMatchObject({ ok: false });
    expect(validate({ side: "buy", type: "limit", qty: 10, limit: 1100 }, tse, 1e9, 0)).toMatchObject({ ok: false });
    expect(validate({ side: "buy", type: "market", qty: 10 }, { ...tse, queue: "buy" }, 1e9, 0)).toMatchObject({ ok: false });
    expect(validate({ side: "sell", type: "market", qty: 10 }, tse, 1e9, 5)).toMatchObject({ ok: false });
    const ok = validate({ side: "buy", type: "market", qty: 10 }, tse, 1e9, 0);
    expect(ok.ok && ok.price).toBe(1001); // 0.1% slippage, rounded to a rial-toman integer
    expect(ok.ok && ok.fee).toBeCloseTo(10 * 1001 * 0.003712, 6);
  });
  it("cash check and limit fills", () => {
    expect(validate({ side: "buy", type: "market", qty: 1 }, { price: 100, market: "crypto", open: true, queue: null }, 50, 0)).toMatchObject({ ok: false, reason: "موجودی کافی نیست" });
    expect(limitFill("buy", 100, { price: 99, market: "crypto", open: true, queue: null })).toBe(99);
    expect(limitFill("buy", 100, { price: 101, market: "crypto", open: true, queue: null })).toBeNull();
    expect(limitFill("sell", 100, { ...tse, price: 1010, open: false })).toBeNull();
  });
});

describe("api keys and webhooks", async () => {
  const { ipAllowed } = await import("../lib/server/apikeys");
  const { privateAddr, sign } = await import("../lib/server/webhook");
  it("ip allow-list", () => {
    expect(ipAllowed("1.2.3.4", [])).toBe(true);
    expect(ipAllowed("203.0.113.9", ["203.0.113.0/24"])).toBe(true);
    expect(ipAllowed("203.0.114.9", ["203.0.113.0/24"])).toBe(false);
    expect(ipAllowed("::ffff:10.0.0.1", ["10.0.0.1"])).toBe(true);
  });
  it("SSRF ranges", () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) expect(privateAddr(a), a).toBe(true);
    for (const a of ["8.8.8.8", "185.143.233.1", "2606:4700::1111"]) expect(privateAddr(a), a).toBe(false);
  });
  it("signature", () => { expect(sign("s", "1", "{}")).toMatch(/^[0-9a-f]{64}$/); expect(sign("s", "1", "{}")).not.toBe(sign("s", "2", "{}")); });
});

describe("ai assistant", async () => {
  const { ADVICE, anonymize, answer } = await import("../lib/ai/assistant");
  it("advice detection and anonymising samples", () => {
    expect(ADVICE.test("فولاد بخرم؟")).toBe(true); expect(ADVICE.test("پیش‌بینی قیمت دلار")).toBe(true); expect(ADVICE.test("P/E فولاد چند است؟")).toBe(false);
    expect(anonymize("ایمیلم a.b@x.com و شماره 09121234567")).toBe("ایمیلم [ایمیل] و شماره [شماره]");
  });
  it("script mode repairs once using the parser's error, and has no tools", async () => {
    process.env.AI_BASE_URL = "http://mock.local/v1"; process.env.AI_MODEL = "m";
    const calls: { tools?: unknown }[] = []; const replies = ["```\nx = sma(close)\n```", "```\nx = sma(close, 20)\nplot(x)\n```\nدرست شد"];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (_u: string, init: { body: string }) => { const b = JSON.parse(init.body); calls.push(b); return new Response(JSON.stringify({ choices: [{ message: { content: replies.shift() } }], usage: { total_tokens: 10 } })); }) as never;
    try {
      const a = await answer("script", { text: "میانگین ۲۰" }, 1);
      expect(a.code).toBe("x = sma(close, 20)\nplot(x)"); expect(a.codeErrors).toEqual([]); expect(calls.length).toBe(2); expect(calls[0].tools).toBeUndefined();
    } finally { globalThis.fetch = orig; delete process.env.AI_BASE_URL; delete process.env.AI_MODEL; }
  });
});
