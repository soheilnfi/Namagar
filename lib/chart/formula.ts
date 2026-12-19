// Formula symbols such as "=BTCUSDT/ETHUSDT" or "=(XAUUSD*USDTIRT)/31.1035". A tiny recursive-descent parser:
// numbers, symbols, + - * / and parentheses only — no identifiers are ever evaluated as code.
import type { Candle } from "../market/types";

type Node = { k: "n"; v: number } | { k: "s"; s: string } | { k: "op"; op: "+" | "-" | "*" | "/"; a: Node; b: Node } | { k: "neg"; a: Node };

export function parseFormula(src: string): Node {
  const s = src.replace(/^=/, "").toUpperCase().replace(/\s+/g, "");
  if (!s || s.length > 120) throw new Error("فرمول خالی یا بیش از حد طولانی است");
  let i = 0;
  const peek = () => s[i];
  const expr = (): Node => { let a = term(); while (peek() === "+" || peek() === "-") { const op = s[i++] as "+" | "-"; a = { k: "op", op, a, b: term() }; } return a; };
  const term = (): Node => { let a = unary(); while (peek() === "*" || peek() === "/") { const op = s[i++] as "*" | "/"; a = { k: "op", op, a, b: unary() }; } return a; };
  const unary = (): Node => (peek() === "-" ? (i++, { k: "neg", a: unary() }) : atom());
  const atom = (): Node => {
    if (peek() === "(") { i++; const e = expr(); if (s[i++] !== ")") throw new Error("پرانتز بسته نشده"); return e; }
    const m = /^(\d+(\.\d+)?)/.exec(s.slice(i)); if (m) { i += m[0].length; return { k: "n", v: Number(m[0]) }; }
    const y = /^[A-Z][A-Z0-9_]{2,29}/.exec(s.slice(i)); if (y) { i += y[0].length; return { k: "s", s: y[0] }; }
    throw new Error(`نویسه‌ی نامعتبر در فرمول: ${s[i] ?? "پایان"}`);
  };
  const n = expr(); if (i !== s.length) throw new Error(`نویسه‌ی اضافه در فرمول: ${s[i]}`);
  return n;
}
export function symbolsOf(n: Node, out = new Set<string>()): Set<string> {
  if (n.k === "s") out.add(n.s); else if (n.k === "op") { symbolsOf(n.a, out); symbolsOf(n.b, out); } else if (n.k === "neg") symbolsOf(n.a, out);
  return out;
}
function ev(n: Node, get: (s: string) => number): number {
  switch (n.k) {
    case "n": return n.v; case "s": return get(n.s); case "neg": return -ev(n.a, get);
    case "op": { const a = ev(n.a, get), b = ev(n.b, get); return n.op === "+" ? a + b : n.op === "-" ? a - b : n.op === "*" ? a * b : b === 0 ? NaN : a / b; }
  }
}
/** Evaluate on bars aligned by time (bars present in every series only). High/low are approximations. */
export function evalFormula(n: Node, series: Record<string, Candle[]>): Candle[] {
  const syms = [...symbolsOf(n)]; if (!syms.length) throw new Error("فرمول باید دست‌کم یک نماد داشته باشد");
  const maps = syms.map((s) => new Map((series[s] ?? []).map((c) => [c.t, c])));
  const times = [...maps[0].keys()].filter((t) => maps.every((m) => m.has(t))).sort((a, b) => a - b);
  const out: Candle[] = [];
  for (const t of times) {
    const at = (f: "o" | "h" | "l" | "c") => ev(n, (s) => maps[syms.indexOf(s)].get(t)![f]);
    const o = at("o"), c = at("c"), h1 = at("h"), l1 = at("l");
    if (![o, c, h1, l1].every(Number.isFinite)) continue;
    out.push({ t, o, c, h: Math.max(o, c, h1, l1), l: Math.min(o, c, h1, l1), v: 0 });
  }
  return out;
}
/** Evaluate on single values (e.g. latest prices for alerts). */
export function evalNode(n: Node, values: Record<string, number>): number { return ev(n, (s) => values[s] ?? NaN); }
