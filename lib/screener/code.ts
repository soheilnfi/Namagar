// Code filters (spec §6): a tiny, closed expression language. It is parsed into a tree and evaluated
// over numbers only — no identifiers are ever run as code, no loops, no calls except a fixed list.
// Accepts the product's own names (rsi14 > 70 and volRatio > 2) and the common tsetmc filter style
// ((pl)>(py) && (tvol)>(bvol), ct.Buy_I_Volume, pd1/qd1…). Unknown names are reported at compile time.
import { METRICS, type Metric } from "./eval";

export type Node =
  | { k: "n"; v: number } | { k: "v"; name: string }
  | { k: "u"; op: "-" | "!"; a: Node } | { k: "b"; op: string; a: Node; b: Node }
  | { k: "f"; fn: string; args: Node[] };

/** tsetmc-style variables and what they mean (shown in the help panel). */
export const TSE_VARS: Record<string, string> = {
  pl: "آخرین قیمت", pc: "قیمت پایانی", py: "قیمت دیروز", pf: "اولین قیمت", pmin: "کمترین قیمت روز", pmax: "بیشترین قیمت روز",
  tmax: "سقف مجاز", tmin: "کف مجاز", tvol: "حجم", tval: "ارزش معاملات", tno: "تعداد معاملات", z: "تعداد سهام", mv: "ارزش بازار",
  eps: "EPS", pe: "P/E", plp: "درصد آخرین قیمت", pcp: "درصد قیمت پایانی", bvol: "حجم مبنا (اگر موجود باشد)",
  "ct.Buy_I_Volume": "حجم خرید حقیقی", "ct.Buy_N_Volume": "حجم خرید حقوقی", "ct.Sell_I_Volume": "حجم فروش حقیقی", "ct.Sell_N_Volume": "حجم فروش حقوقی",
  "ct.Buy_CountI": "تعداد خریدار حقیقی", "ct.Buy_CountN": "تعداد خریدار حقوقی", "ct.Sell_CountI": "تعداد فروشنده حقیقی", "ct.Sell_CountN": "تعداد فروشنده حقوقی",
  pd1: "قیمت بهترین خرید", qd1: "حجم بهترین خرید", zd1: "تعداد بهترین خرید", po1: "قیمت بهترین فروش", qo1: "حجم بهترین فروش", zo1: "تعداد بهترین فروش",
};
for (const i of [2, 3]) for (const [p, fa] of [["pd", "قیمت خرید"], ["qd", "حجم خرید"], ["zd", "تعداد خرید"], ["po", "قیمت فروش"], ["qo", "حجم فروش"], ["zo", "تعداد فروش"]]) TSE_VARS[`${p}${i}`] = `${fa} ردیف ${i}`;
const FNS: Record<string, (a: number[]) => number> = {
  abs: (a) => Math.abs(a[0]), min: (a) => Math.min(...a), max: (a) => Math.max(...a), round: (a) => Math.round(a[0]), sqrt: (a) => Math.sqrt(a[0]),
  between: (a) => (a[0] >= a[1] && a[0] <= a[2] ? 1 : 0),
};
export const KNOWN = new Set<string>([...Object.keys(METRICS), ...Object.keys(TSE_VARS)]);
const LIMIT = { src: 3000, nodes: 600, depth: 40 };

export class CodeError extends Error {}
/** Parse a filter. Throws CodeError with a Persian message and position. */
export function compileFilter(src: string): Node {
  if (src.length > LIMIT.src) throw new CodeError("کد فیلتر بیش از حد طولانی است");
  const s = src.replace(/\/\/[^\n]*/g, " ").replace(/\b(?:true)\s*==\s*/g, ""); // drop comments and the common "true==(...)" wrapper
  let i = 0, nodes = 0, depth = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const at = (t: string) => { ws(); return s.startsWith(t, i); };
  const word = (w: string) => { ws(); const m = new RegExp(`^${w}(?![\\w\\u0600-\\u06FF])`).exec(s.slice(i)); if (m) { i += m[0].length; return true; } return false; };
  const eat = (t: string) => { if (at(t)) { i += t.length; return true; } return false; };
  const fail = (msg: string): never => { throw new CodeError(`${msg} (نویسه‌ی ${i + 1})`); };
  const mk = <T extends Node>(n: T): T => { if (++nodes > LIMIT.nodes) fail("فیلتر بیش از حد بزرگ است"); return n; };
  const nest = <T>(f: () => T): T => { if (++depth > LIMIT.depth) fail("تودرتویی بیش از حد"); try { return f(); } finally { depth--; } };
  const or = (): Node => nest(() => { let a = and(); while (eat("||") || word("or") || word("یا")) a = mk({ k: "b", op: "||", a, b: and() }); return a; });
  const and = (): Node => { let a = not(); while (eat("&&") || word("and") || word("و")) a = mk({ k: "b", op: "&&", a, b: not() }); return a; };
  const not = (): Node => { if ((at("!") && !at("!=") && eat("!")) || word("not")) return mk({ k: "u", op: "!", a: not() }); return cmp(); };
  const cmp = (): Node => {
    const a = add();
    for (const op of [">=", "<=", "==", "!=", ">", "<", "="]) if (eat(op)) { const b = add(); return mk({ k: "b", op: op === "=" ? "==" : op, a, b }); }
    return a;
  };
  const add = (): Node => { let a = mul(); for (;;) { if (eat("+")) a = mk({ k: "b", op: "+", a, b: mul() }); else if (at("-") ) { i++; a = mk({ k: "b", op: "-", a, b: mul() }); } else return a; } };
  const mul = (): Node => { let a = un(); for (;;) { const op = eat("*") ? "*" : eat("/") ? "/" : eat("%") ? "%" : null; if (!op) return a; a = mk({ k: "b", op, a, b: un() }); } };
  const un = (): Node => (eat("-") ? mk({ k: "u", op: "-", a: un() }) : atom());
  const atom = (): Node => {
    ws();
    if (eat("(")) { const e = or(); if (!eat(")")) fail("پرانتز بسته نشده"); return e; }
    const n = /^\d+(\.\d+)?([eE][+-]?\d+)?/.exec(s.slice(i)); if (n) { i += n[0].length; return mk({ k: "n", v: Number(n[0]) }); }
    if (word("true")) return mk({ k: "n", v: 1 }); if (word("false")) return mk({ k: "n", v: 0 });
    const id = /^[A-Za-z_][\w]*(\.[A-Za-z_]\w*)?/.exec(s.slice(i));
    if (id) {
      i += id[0].length; const name = id[0];
      if (eat("(")) {
        const fn = name.toLowerCase(); if (!FNS[fn]) fail(`تابع ناشناخته: ${name}`);
        const args: Node[] = []; if (!eat(")")) { do args.push(or()); while (eat(",")); if (!eat(")")) fail("پرانتز تابع بسته نشده"); }
        if (!args.length || args.length > 10) fail(`تعداد ورودی‌های ${name} نادرست است`);
        return mk({ k: "f", fn, args });
      }
      const key = KNOWN.has(name) ? name : [...KNOWN].find((k) => k.toLowerCase() === name.toLowerCase());
      if (!key) fail(`متغیر ناشناخته: ${name}`);
      return mk({ k: "v", name: key! });
    }
    return fail(i >= s.length ? "فیلتر ناتمام است" : `نویسه‌ی نامعتبر: ${s[i]}`);
  };
  const tree = or(); ws(); if (i < s.length) fail(`نویسه‌ی اضافه: ${s[i]}`);
  return tree;
}
/** Number of comparisons (counts toward the plan's condition limit). */
export function countCompares(n: Node): number {
  switch (n.k) { case "b": return (["<", ">", "<=", ">=", "==", "!="].includes(n.op) ? 1 : 0) + countCompares(n.a) + countCompares(n.b); case "u": return countCompares(n.a); case "f": return n.args.reduce((a, x) => a + countCompares(x), 0); default: return 0; }
}
/** Evaluate; a missing variable is NaN, which makes every comparison with it false. */
export function evalFilter(n: Node, vars: Record<string, number | undefined>): number {
  switch (n.k) {
    case "n": return n.v;
    case "v": { const v = vars[n.name]; return v == null ? NaN : v; }
    case "u": { const a = evalFilter(n.a, vars); return n.op === "-" ? -a : truthy(a) ? 0 : 1; }
    case "f": return FNS[n.fn](n.args.map((x) => evalFilter(x, vars)));
    case "b": {
      if (n.op === "&&") return truthy(evalFilter(n.a, vars)) && truthy(evalFilter(n.b, vars)) ? 1 : 0;
      if (n.op === "||") return truthy(evalFilter(n.a, vars)) || truthy(evalFilter(n.b, vars)) ? 1 : 0;
      const a = evalFilter(n.a, vars), b = evalFilter(n.b, vars);
      switch (n.op) {
        case "+": return a + b; case "-": return a - b; case "*": return a * b; case "/": return b === 0 ? NaN : a / b; case "%": return b === 0 ? NaN : a % b;
        case ">": return a > b ? 1 : 0; case "<": return a < b ? 1 : 0; case ">=": return a >= b ? 1 : 0; case "<=": return a <= b ? 1 : 0;
        case "==": return a === b ? 1 : 0; case "!=": return a !== b && !Number.isNaN(a) && !Number.isNaN(b) ? 1 : 0;
      }
    }
  }
  return NaN;
}
const truthy = (x: number) => !Number.isNaN(x) && x !== 0;
export const passes = (n: Node, vars: Record<string, number | undefined>) => truthy(evalFilter(n, vars));

/** tsetmc-style variables for a market-watch row. */
export function tseVars(r: { last: number; close: number; yesterday: number; first: number; low: number; high: number; maxAllowed: number; minAllowed: number; volume: number; value: number; trades: number;
  shares: number; marketCap: number; eps: number | null; pe: number | null; lastPct: number; closePct: number; levels: { bidQty: number; bidCount: number; bid: number; ask: number; askCount: number; askQty: number }[];
  buyIVol: number; buyNVol: number; sellIVol: number; sellNVol: number; buyICount: number; buyNCount: number; sellICount: number; sellNCount: number }) {
  const v: Record<string, number | undefined> = { pl: r.last, pc: r.close, py: r.yesterday, pf: r.first, pmin: r.low, pmax: r.high, tmax: r.maxAllowed, tmin: r.minAllowed, tvol: r.volume, tval: r.value, tno: r.trades,
    z: r.shares, mv: r.marketCap, eps: r.eps ?? undefined, pe: r.pe ?? undefined, plp: r.lastPct, pcp: r.closePct,
    "ct.Buy_I_Volume": r.buyIVol, "ct.Buy_N_Volume": r.buyNVol, "ct.Sell_I_Volume": r.sellIVol, "ct.Sell_N_Volume": r.sellNVol,
    "ct.Buy_CountI": r.buyICount, "ct.Buy_CountN": r.buyNCount, "ct.Sell_CountI": r.sellICount, "ct.Sell_CountN": r.sellNCount };
  r.levels.slice(0, 3).forEach((l, k) => Object.assign(v, { [`pd${k + 1}`]: l.bid, [`qd${k + 1}`]: l.bidQty, [`zd${k + 1}`]: l.bidCount, [`po${k + 1}`]: l.ask, [`qo${k + 1}`]: l.askQty, [`zo${k + 1}`]: l.askCount }));
  return v;
}
/** The same names for any symbol with daily candles (crypto, gold, FX…): last bar as "today". */
export function candleVars(c: { o: number; h: number; l: number; c: number; v: number }[]) {
  const n = c.length; if (!n) return {}; const t = c[n - 1], y = n > 1 ? c[n - 2].c : undefined;
  const p = y ? ((t.c - y) / y) * 100 : undefined;
  return { pl: t.c, pc: t.c, py: y, pf: t.o, pmin: t.l, pmax: t.h, tvol: t.v, plp: p, pcp: p } as Record<string, number | undefined>;
}
export const metricVars = (m: Partial<Record<Metric, number>>) => m as Record<string, number | undefined>;
