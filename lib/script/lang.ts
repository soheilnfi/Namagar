// Namagar Script (نماگراسکریپت): a small time-series language for indicators, strategies and alerts.
// User code is NEVER handed to the host JavaScript engine: it is lexed, parsed into an AST and walked by
// this interpreter, which only knows the builtins below. There is no way to reach the network, files,
// the clock, globals or other processes. Every evaluation step is counted and capped, and all inputs
// (source length, nesting, bars, plots, signals, history depth, loop size) are bounded.
//
// Execution model (like Pine): the whole script runs once per bar, oldest first. Every variable is a
// series; `x[1]` is its value on the previous bar. `var x = …` keeps its value across bars, a plain
// `x = …` starts each bar as na. buy/sell/exit record a signal on the bar's close; the backtester fills
// it at the next bar's open, so a strategy cannot trade on a price it has not seen yet.
import type { Candle } from "../market/types";

export class ScriptError extends Error {
  constructor(msg: string, public line = 0, public col = 0) { super(msg); }
  get where() { return this.line ? `خط ${this.line}` : ""; }
}
export const LIMITS = { source: 20_000, depth: 48, bars: 5000, plots: 12, inputs: 30, signals: 20_000, alerts: 5000, history: 5000,
  window: 1000, callsites: 200, others: 3, steps: 20_000_000, label: 80 };

// ---------- lexer ----------
type TokT = "num" | "str" | "id" | "op" | "nl" | "indent" | "dedent" | "eof";
type Tok = { t: TokT; v: string; line: number; col: number };
const isDigit = (c: string) => (c >= "0" && c <= "9") || (c >= "۰" && c <= "۹") || (c >= "٠" && c <= "٩");
const digit = (c: string) => (c >= "۰" && c <= "۹" ? String(c.charCodeAt(0) - 0x6f0) : c >= "٠" && c <= "٩" ? String(c.charCodeAt(0) - 0x660) : c);
const isIdStart = (c: string) => /[\p{L}_]/u.test(c);
const isIdPart = (c: string) => /[\p{L}\p{N}_.‌]/u.test(c);
const OPS = [":=", "+=", "-=", "==", "!=", "<=", ">=", "&&", "||", "+", "-", "*", "/", "%", "<", ">", "=", "(", ")", "[", "]", ",", "?", ":", "!"];

export function lex(src: string): Tok[] {
  if (src.length > LIMITS.source) throw new ScriptError(`اسکریپت بلندتر از ${LIMITS.source.toLocaleString("fa-IR")} نویسه است`);
  src = src.replace(/\r\n?/g, "\n");
  const out: Tok[] = []; const indents = [0]; let depth = 0; let i = 0, line = 1, col = 1, lineStart = true;
  const push = (t: TokT, v: string, c = col) => out.push({ t, v, line, col: c });
  while (i < src.length) {
    if (lineStart && depth === 0) {
      let w = 0, j = i;
      while (j < src.length && (src[j] === " " || src[j] === "\t")) { w += src[j] === "\t" ? 4 : 1; j++; }
      if (j >= src.length || src[j] === "\n" || src.startsWith("//", j)) { // blank or comment-only line
        while (j < src.length && src[j] !== "\n") j++;
        i = j + 1; line++; col = 1; continue;
      }
      if (w > indents[indents.length - 1]) { indents.push(w); push("indent", "", 1); }
      else while (w < indents[indents.length - 1]) {
        indents.pop(); push("dedent", "", 1);
        if (w > indents[indents.length - 1]) throw new ScriptError("تورفتگی با خط‌های بالا جور نیست", line, 1);
      }
      col += j - i; i = j; lineStart = false; continue;
    }
    const c = src[i];
    if (c === "\n") { if (depth === 0) { if (out.length && out[out.length - 1].t !== "nl") push("nl", ""); lineStart = true; } i++; line++; col = 1; continue; }
    if (c === " " || c === "\t" || c === "‌") { i++; col++; continue; }
    if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") i++; continue; }
    const start = col;
    if (isDigit(c) || (c === "." && isDigit(src[i + 1] ?? ""))) {
      let s = ""; while (i < src.length && (isDigit(src[i]) || src[i] === "." || src[i] === "٫")) { s += src[i] === "٫" ? "." : digit(src[i]); i++; col++; }
      if ((src[i] === "e" || src[i] === "E") && /[-+\d]/.test(src[i + 1] ?? "")) { s += "e"; i++; col++; if (src[i] === "-" || src[i] === "+") { s += src[i]; i++; col++; } while (i < src.length && isDigit(src[i])) { s += digit(src[i]); i++; col++; } }
      if (!Number.isFinite(Number(s))) throw new ScriptError(`عدد نامعتبر «${s}»`, line, start);
      push("num", s, start); continue;
    }
    if (c === '"' || c === "'") {
      let s = ""; i++; col++;
      while (i < src.length && src[i] !== c) {
        if (src[i] === "\n") throw new ScriptError("رشته بسته نشده", line, start);
        if (src[i] === "\\" && i + 1 < src.length) { const e = src[i + 1]; s += e === "n" ? " " : e; i += 2; col += 2; continue; }
        s += src[i]; i++; col++;
      }
      if (i >= src.length) throw new ScriptError("رشته بسته نشده", line, start);
      i++; col++; if (s.length > 200) throw new ScriptError("رشته بلندتر از ۲۰۰ نویسه است", line, start);
      push("str", s, start); continue;
    }
    if (isIdStart(c)) {
      let s = ""; while (i < src.length && isIdPart(src[i])) { s += src[i]; i++; col++; }
      push("id", s.replace(/‌+$/, ""), start); continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new ScriptError(`نویسه‌ی نامعتبر «${c}»`, line, col);
    if (op === "(" || op === "[") depth++;
    if (op === ")" || op === "]") depth = Math.max(0, depth - 1);
    push("op", op, start); i += op.length; col += op.length;
  }
  if (out.length && out[out.length - 1].t !== "nl") push("nl", "");
  while (indents.length > 1) { indents.pop(); push("dedent", ""); }
  push("eof", "");
  return out;
}

// ---------- parser ----------
type Pos = { id: number; line: number; col: number };
export type Expr = Pos & (
  | { k: "num"; v: number } | { k: "str"; v: string } | { k: "bool"; v: boolean } | { k: "na" }
  | { k: "id"; name: string } | { k: "un"; op: string; a: Expr } | { k: "bin"; op: string; a: Expr; b: Expr }
  | { k: "tern"; c: Expr; a: Expr; b: Expr } | { k: "call"; name: string; args: Expr[]; named: Record<string, Expr> }
  | { k: "idx"; a: Expr; n: Expr });
export type Stmt = Pos & (
  | { k: "decl"; name: string; persist: boolean; e: Expr } | { k: "set"; name: string; op: string; e: Expr }
  | { k: "if"; c: Expr; then: Stmt[]; else: Stmt[] | null } | { k: "for"; name: string; from: Expr; to: Expr; by: Expr | null; body: Stmt[] }
  | { k: "break" } | { k: "continue" } | { k: "expr"; e: Expr });

// Persian and Pine-style names map to one builtin.
const ALIAS: Record<string, string> = {
  "خرید": "buy", "فروش": "sell", "خروج": "exit", "رسم": "plot", "ورودی": "input", "هشدار": "alert", "خط_افقی": "hline",
  "میانگین": "sma", "میانگین_نمایی": "ema", "قدرت_نسبی": "rsi", "بیشترین": "highest", "کمترین": "lowest",
  "تقاطع_بالا": "crossover", "تقاطع_پایین": "crossunder", "نماد": "security",
  "قیمت_پایانی": "close", "قیمت_باز": "open", "قیمت_سقف": "high", "قیمت_کف": "low", "حجم_معامله": "volume",
};
const KW_FA: Record<string, string> = { "اگر": "if", "وگرنه": "else", "و": "and", "یا": "or", "نه": "not", "درست": "true", "نادرست": "false", "برای": "for", "تا": "to" };
export function canonical(name: string) {
  let n = ALIAS[name] ?? name;
  if (n.startsWith("ta.") || n.startsWith("math.")) n = n.slice(n.indexOf(".") + 1);
  if (n.startsWith("input.")) n = "input";
  if (n === "request.security") n = "security";
  return n;
}

export function parse(src: string): Stmt[] {
  const toks = lex(src).map((t) => (t.t === "id" && KW_FA[t.v] ? { ...t, v: KW_FA[t.v] } : t));
  let p = 0, nid = 0, depth = 0;
  const peek = (o = 0) => toks[Math.min(p + o, toks.length - 1)];
  const at = (v: string, t: TokT = "op") => peek().t === t && peek().v === v;
  const atKw = (v: string) => peek().t === "id" && peek().v === v;
  const err = (msg: string, t = peek()): never => { throw new ScriptError(msg, t.line, t.col); };
  const expect = (v: string) => { if (!at(v)) err(`انتظار «${v}» می‌رفت${peek().v ? ` ولی «${peek().v}» آمد` : ""}`); return toks[p++]; };
  const pos = (t: Tok): Pos => ({ id: ++nid, line: t.line, col: t.col });
  const deeper = <T>(f: () => T): T => { if (++depth > LIMITS.depth) err("عبارت بیش از حد تودرتو است"); try { return f(); } finally { depth--; } };

  const primary = (): Expr => deeper(() => {
    const t = peek();
    if (t.t === "num") { p++; return { ...pos(t), k: "num", v: Number(t.v) }; }
    if (t.t === "str") { p++; return { ...pos(t), k: "str", v: t.v }; }
    if (at("(")) { p++; const e = expr(); expect(")"); return e; }
    if (t.t === "id") {
      p++;
      if (t.v === "true" || t.v === "false") return { ...pos(t), k: "bool", v: t.v === "true" };
      if (t.v === "na" && !at("(")) return { ...pos(t), k: "na" };
      if (at("(")) {
        p++; const args: Expr[] = []; const named: Record<string, Expr> = {};
        while (!at(")")) {
          if (peek().t === "id" && peek(1).t === "op" && peek(1).v === "=") { const nm = toks[p].v; p += 2; named[nm] = expr(); }
          else { if (Object.keys(named).length) err("آرگومان بی‌نام بعد از آرگومان نام‌دار نمی‌آید"); args.push(expr()); }
          if (!at(")")) expect(",");
          if (args.length > 12) err("آرگومان‌ها بیش از حد است");
        }
        p++;
        return { ...pos(t), k: "call", name: canonical(t.v), args, named };
      }
      return { ...pos(t), k: "id", name: canonical(t.v) };
    }
    return err(t.t === "nl" || t.t === "eof" ? "عبارت ناقص است" : `«${t.v}» این‌جا معنی ندارد`);
  });
  const postfix = (): Expr => { let e = primary(); while (at("[")) { const t = toks[p++]; const n = expr(); expect("]"); e = { ...pos(t), k: "idx", a: e, n }; } return e; };
  const unary = (): Expr => deeper(() => {
    const t = peek();
    if (at("-") || at("+")) { p++; return { ...pos(t), k: "un", op: t.v, a: unary() }; }
    if (at("!") || atKw("not")) { p++; return { ...pos(t), k: "un", op: "not", a: unary() }; }
    return postfix();
  });
  // `and`/`or` are words (or && / ||); everything else is an operator token
  const opOf = (t: Tok) => t.t === "op" ? (t.v === "&&" ? "and" : t.v === "||" ? "or" : t.v) : t.t === "id" && (t.v === "and" || t.v === "or") ? t.v : null;
  const binary = (next: () => Expr, ops: string[]) => (): Expr => {
    let a = next();
    for (;;) {
      const t = peek(); const op = opOf(t);
      if (!op || !ops.includes(op)) return a;
      p++; a = { ...pos(t), k: "bin", op, a, b: next() };
    }
  };
  const mul = binary(unary, ["*", "/", "%"]);
  const add = binary(mul, ["+", "-"]);
  const cmp = binary(add, ["<", "<=", ">", ">=", "==", "!="]);
  const and = binary(cmp, ["and"]);
  const or = binary(and, ["or"]);
  function expr(): Expr {
    return deeper(() => {
      const c = or();
      if (!at("?")) return c;
      const t = toks[p++]; const a = expr(); expect(":"); const b = expr();
      return { ...pos(t), k: "tern", c, a, b };
    });
  }
  const endLine = () => { if (peek().t === "nl") p++; else if (peek().t !== "eof" && peek().t !== "dedent") err(`انتظار پایان خط می‌رفت ولی «${peek().v}» آمد`); };
  const block = (): Stmt[] => {
    endLine(); if (peek().t !== "indent") err("بعد از این خط یک بلوک تورفته لازم است");
    p++; const body: Stmt[] = [];
    while (peek().t !== "dedent" && peek().t !== "eof") body.push(stmt());
    if (peek().t === "dedent") p++;
    return body;
  };
  function stmt(): Stmt {
    return deeper((): Stmt => {
      const t = peek();
      if (t.t === "id" && t.v === "if") {
        p++; const c = expr(); const then = block(); let els: Stmt[] | null = null;
        if (atKw("else")) { const et = toks[p++]; if (atKw("if")) els = [stmt()]; else { els = block(); void et; } }
        return { ...pos(t), k: "if", c, then, else: els };
      }
      if (t.t === "id" && t.v === "for") {
        p++; const nt = peek(); if (nt.t !== "id") err("نام متغیر حلقه لازم است"); p++; expect("=");
        const from = expr(); if (!atKw("to")) err("انتظار «to» می‌رفت"); p++; const to = expr();
        let by: Expr | null = null; if (atKw("by")) { p++; by = expr(); }
        return { ...pos(t), k: "for", name: canonical(nt.v), from, to, by, body: block() };
      }
      if (t.t === "id" && (t.v === "break" || t.v === "continue")) { p++; endLine(); return { ...pos(t), k: t.v }; }
      if (t.t === "id" && t.v === "var" && peek(1).t === "id") {
        p++; const nt = toks[p++]; expect("="); const e = expr(); endLine();
        return { ...pos(t), k: "decl", name: canonical(nt.v), persist: true, e };
      }
      if (t.t === "id" && peek(1).t === "op" && [":=", "=", "+=", "-="].includes(peek(1).v)) {
        p++; const op = toks[p++].v; const e = expr(); endLine();
        return op === "=" ? { ...pos(t), k: "decl", name: canonical(t.v), persist: false, e } : { ...pos(t), k: "set", name: canonical(t.v), op, e };
      }
      const e = expr(); endLine();
      return { ...pos(t), k: "expr", e };
    });
  }
  const prog: Stmt[] = [];
  while (peek().t !== "eof") { if (peek().t === "nl") { p++; continue; } if (peek().t === "indent") err("تورفتگی بی‌جا"); prog.push(stmt()); }
  return prog;
}

// ---------- static checks ----------
const SERIES = new Set(["open", "high", "low", "close", "volume", "time", "bar_index", "hl2", "hlc3", "ohlc4"]);
export const COLORS: Record<string, string> = {
  "color.red": "#f23645", "color.green": "#089981", "color.blue": "#2962ff", "color.orange": "#ff9800", "color.purple": "#9c27b0",
  "color.yellow": "#fdd835", "color.teal": "#00bcd4", "color.gray": "#787b86", "color.white": "#ffffff", "color.black": "#131722",
  "قرمز": "#f23645", "سبز": "#089981", "آبی": "#2962ff", "نارنجی": "#ff9800", "بنفش": "#9c27b0", "زرد": "#fdd835", "خاکستری": "#787b86",
};
type Spec = { min: number; max: number; state?: boolean };
// arity and whether the call keeps per-call-site state (counted against LIMITS.callsites)
const BUILTINS: Record<string, Spec> = {
  sma: { min: 2, max: 2, state: true }, ema: { min: 2, max: 2, state: true }, rma: { min: 2, max: 2, state: true }, wma: { min: 2, max: 2, state: true },
  rsi: { min: 2, max: 2, state: true }, stdev: { min: 2, max: 2, state: true }, highest: { min: 1, max: 2, state: true }, lowest: { min: 1, max: 2, state: true },
  sum: { min: 2, max: 2, state: true }, change: { min: 1, max: 2, state: true }, mom: { min: 1, max: 2, state: true }, roc: { min: 2, max: 2, state: true },
  crossover: { min: 2, max: 2, state: true }, crossunder: { min: 2, max: 2, state: true }, cross: { min: 2, max: 2, state: true },
  tr: { min: 0, max: 0 }, atr: { min: 1, max: 1, state: true }, macd: { min: 1, max: 3, state: true }, macd_signal: { min: 1, max: 4, state: true },
  macd_hist: { min: 1, max: 4, state: true }, bb_upper: { min: 1, max: 3, state: true }, bb_lower: { min: 1, max: 3, state: true },
  vwma: { min: 2, max: 2, state: true }, obv: { min: 0, max: 0, state: true }, stoch: { min: 1, max: 1, state: true }, cci: { min: 1, max: 1, state: true },
  barssince: { min: 1, max: 1, state: true }, valuewhen: { min: 2, max: 2, state: true },
  abs: { min: 1, max: 1 }, max: { min: 1, max: 8 }, min: { min: 1, max: 8 }, round: { min: 1, max: 2 }, floor: { min: 1, max: 1 }, ceil: { min: 1, max: 1 },
  sqrt: { min: 1, max: 1 }, pow: { min: 2, max: 2 }, log: { min: 1, max: 1 }, exp: { min: 1, max: 1 }, sign: { min: 1, max: 1 },
  nz: { min: 1, max: 2 }, na: { min: 1, max: 1 }, str: { min: 1, max: 2 },
  input: { min: 1, max: 4 }, plot: { min: 1, max: 3 }, hline: { min: 1, max: 3 }, alert: { min: 1, max: 2 }, security: { min: 1, max: 2 },
  buy: { min: 0, max: 1 }, sell: { min: 0, max: 1 }, exit: { min: 0, max: 1 },
  indicator: { min: 0, max: 12 }, strategy: { min: 0, max: 12 }, study: { min: 0, max: 12 },
};
export const BUILTIN_NAMES = Object.keys(BUILTINS);

export type Program = { ast: Stmt[]; securities: string[]; persist: Set<string>; names: Set<string>; isStrategy: boolean };

export function compile(src: string): Program {
  const ast = parse(src);
  const names = new Set<string>(), persist = new Set<string>(), securities = new Set<string>(); let stateful = 0, isStrategy = false;
  const declared = new Set<string>();
  const ex = (e: Expr): void => {
    switch (e.k) {
      case "id":
        if (!SERIES.has(e.name) && !declared.has(e.name) && !COLORS[e.name]) throw new ScriptError(`«${e.name}» تعریف نشده`, e.line, e.col);
        return;
      case "un": return ex(e.a);
      case "bin": ex(e.a); return ex(e.b);
      case "tern": ex(e.c); ex(e.a); return ex(e.b);
      case "idx": ex(e.a); return ex(e.n);
      case "call": {
        const s = BUILTINS[e.name]; if (!s) throw new ScriptError(`تابع «${e.name}» وجود ندارد`, e.line, e.col);
        const n = e.args.length + Object.keys(e.named).length;
        if (n < s.min || n > s.max) throw new ScriptError(`تابع «${e.name}» ${s.min === s.max ? s.min : `${s.min} تا ${s.max}`} آرگومان می‌گیرد`, e.line, e.col);
        if (s.state && ++stateful > LIMITS.callsites) throw new ScriptError("تعداد فراخوانی توابع سری زمانی بیش از حد است", e.line, e.col);
        if (e.name === "buy" || e.name === "sell" || e.name === "exit") isStrategy = true;
        if (e.name === "security") {
          const a = e.args[0]; if (a?.k !== "str") throw new ScriptError("نماد در security باید متن ثابت باشد، مثل \"USDIRT\"", e.line, e.col);
          securities.add(a.v.toUpperCase()); if (securities.size > LIMITS.others) throw new ScriptError(`حداکثر ${LIMITS.others} نماد دیگر`, e.line, e.col);
        }
        e.args.forEach(ex); Object.values(e.named).forEach(ex); return;
      }
      default: return;
    }
  };
  const st = (s: Stmt, inLoop: boolean): void => {
    switch (s.k) {
      case "decl":
        if (SERIES.has(s.name) || BUILTINS[s.name]) throw new ScriptError(`«${s.name}» نام رزرو‌شده است`, s.line, s.col);
        ex(s.e); declared.add(s.name); names.add(s.name); if (s.persist) persist.add(s.name); return;
      case "set": if (!declared.has(s.name)) throw new ScriptError(`«${s.name}» پیش از این تعریف نشده`, s.line, s.col); return ex(s.e);
      case "if": ex(s.c); s.then.forEach((x) => st(x, inLoop)); s.else?.forEach((x) => st(x, inLoop)); return;
      case "for": ex(s.from); ex(s.to); if (s.by) ex(s.by); declared.add(s.name); names.add(s.name); s.body.forEach((x) => st(x, true)); return;
      case "break": case "continue": if (!inLoop) throw new ScriptError(`«${s.k}» فقط داخل حلقه`, s.line, s.col); return;
      case "expr": return ex(s.e);
    }
  };
  ast.forEach((s) => st(s, false));
  return { ast, securities: [...securities], persist, names, isStrategy };
}

// ---------- interpreter ----------
type Val = number | boolean | string;
export type InputDef = { title: string; def: number | boolean; min?: number; max?: number };
export type Plot = { title: string; color: string; values: number[] };
export type Signal = { bar: number; kind: "buy" | "sell" | "exit"; label: string };
export type RunResult = { plots: Plot[]; hlines: { title: string; value: number; color: string }[]; signals: Signal[]; alerts: { bar: number; msg: string }[]; inputs: InputDef[]; steps: number };
export type RunOpts = { inputs?: Record<string, number | boolean>; maxSteps?: number; others?: Record<string, Candle[]> };

const num = (v: Val): number => (typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : NaN);
const truthy = (v: Val) => (typeof v === "boolean" ? v : typeof v === "number" ? !Number.isNaN(v) && v !== 0 : v.length > 0);
const PALETTE = ["#2962ff", "#ff9800", "#e91e63", "#00bcd4", "#9c27b0", "#fdd835", "#089981", "#f23645"];
/** Labels and messages are plain text: control characters and markup-ish brackets are dropped, length capped. */
export const cleanText = (s: string) => s.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, LIMITS.label);
const fmtNum = (x: number, d = 2) => (Number.isNaN(x) ? "na" : x.toLocaleString("en-US", { maximumFractionDigits: Math.max(0, Math.min(8, d)) }));
class Break { } class Continue { }
const BRK = new Break(), CONT = new Continue();

export function run(prog: Program, candles: Candle[], opts: RunOpts = {}): RunResult {
  const N = candles.length; if (N > LIMITS.bars) throw new ScriptError(`حداکثر ${LIMITS.bars} کندل`);
  const maxSteps = Math.min(opts.maxSteps ?? LIMITS.steps, LIMITS.steps);
  const O = Float64Array.from(candles, (c) => c.o), H = Float64Array.from(candles, (c) => c.h), L = Float64Array.from(candles, (c) => c.l),
    C = Float64Array.from(candles, (c) => c.c), V = Float64Array.from(candles, (c) => c.v);
  const vars = new Map<string, Val[]>(); for (const n of prog.names) vars.set(n, new Array<Val>(N).fill(NaN));
  const inited = new Set<number>(); // `var` declarations already run
  const state = new Map<number, Record<string, Float64Array>>();
  const plots = new Map<number, Plot>(); const hlines = new Map<number, RunResult["hlines"][number]>();
  const signals: Signal[] = []; const alerts: RunResult["alerts"] = []; const inputs = new Map<string, InputDef>();
  const others = new Map<string, Float64Array>();
  let bar = 0, steps = 0;

  const fail = (e: Pos, msg: string): never => { throw new ScriptError(msg, e.line, e.col); };
  const arr = (e: Expr, key: string) => {
    let s = state.get(e.id); if (!s) state.set(e.id, (s = {}));
    return (s[key] ??= new Float64Array(N).fill(NaN));
  };
  const len = (e: Expr, v: Val, max = LIMITS.window) => {
    const n = num(v); if (!Number.isInteger(n) || n < 1 || n > max) fail(e, `طول دوره باید عدد صحیح بین ۱ و ${max} باشد`); return n;
  };
  const window = (src: Float64Array, n: number, f: (acc: number, x: number) => number, init: number) => {
    if (bar + 1 < n) return NaN; let acc = init; steps += n;
    for (let k = bar - n + 1; k <= bar; k++) { const x = src[k]; if (Number.isNaN(x)) return NaN; acc = f(acc, x); }
    return acc;
  };
  // exponential average with SMA seed (matches lib/chart/indicators), recomputed from out[bar-1] so a
  // call site evaluated twice on the same bar stays correct.
  const ema = (out: Float64Array, src: Float64Array, n: number, alpha: number) => {
    const v = src[bar], p = bar > 0 ? out[bar - 1] : NaN; let r: number;
    if (Number.isNaN(v)) r = NaN;
    else if (!Number.isNaN(p)) r = alpha * v + (1 - alpha) * p;
    else r = window(src, n, (a, x) => a + x, 0) / n;
    out[bar] = r; return r;
  };
  const series = (name: string, k: number): number => {
    const j = bar - k; if (j < 0) return NaN;
    switch (name) {
      case "open": return O[j]; case "high": return H[j]; case "low": return L[j]; case "close": return C[j]; case "volume": return V[j];
      case "time": return candles[j].t; case "bar_index": return j;
      case "hl2": return (H[j] + L[j]) / 2; case "hlc3": return (H[j] + L[j] + C[j]) / 3; case "ohlc4": return (O[j] + H[j] + L[j] + C[j]) / 4;
    }
    return NaN;
  };
  const read = (e: Expr, name: string, k: number): Val => {
    if (k > LIMITS.history) fail(e, "ارجاع به گذشته‌ی بیش از حد دور");
    const v = vars.get(name); if (v) { const j = bar - k; return j >= 0 ? v[j] : NaN; }
    if (COLORS[name]) return COLORS[name];
    return series(name, k);
  };
  const other = (e: Expr, sym: string, field: string) => {
    const key = `${sym}:${field}`; let a = others.get(key);
    if (!a) {
      const src = opts.others?.[sym]; if (!src) fail(e, `دیتای نماد ${sym} در دسترس نیست`);
      a = new Float64Array(N).fill(NaN); let j = 0;
      // align by time: the other symbol's bar that opened at or before this bar (same timeframe) → no look-ahead
      for (let i = 0; i < N; i++) {
        while (j + 1 < src!.length && src![j + 1].t <= candles[i].t) j++;
        const c = src![j]; if (c && c.t <= candles[i].t) a[i] = field === "open" ? c.o : field === "high" ? c.h : field === "low" ? c.l : field === "volume" ? c.v : c.c;
      }
      others.set(key, a);
    }
    return a[bar];
  };

  function ev(e: Expr): Val {
    if (++steps > maxSteps) fail(e, "اسکریپت از سقف محاسبه گذشت (حلقه‌ی طولانی یا محاسبه‌ی سنگین)");
    switch (e.k) {
      case "num": case "str": case "bool": return e.v;
      case "na": return NaN;
      case "id": return read(e, e.name, 0);
      case "idx": {
        const k = num(ev(e.n)); if (!Number.isInteger(k) || k < 0) fail(e, "شماره‌ی تاریخچه باید عدد صحیح نامنفی باشد");
        if (e.a.k === "id") return read(e, e.a.name, k);
        const h = arr(e, "h"); const v = num(ev(e.a)); h[bar] = v; const j = bar - k; return j >= 0 ? h[j] : NaN;
      }
      case "un": { const a = ev(e.a); return e.op === "not" ? !truthy(a) : e.op === "-" ? -num(a) : num(a); }
      case "tern": return truthy(ev(e.c)) ? ev(e.a) : ev(e.b);
      case "bin": {
        if (e.op === "and") return truthy(ev(e.a)) && truthy(ev(e.b));
        if (e.op === "or") return truthy(ev(e.a)) || truthy(ev(e.b));
        const a = ev(e.a), b = ev(e.b);
        if (e.op === "+" && (typeof a === "string" || typeof b === "string")) {
          const s = (typeof a === "string" ? a : fmtNum(num(a))) + (typeof b === "string" ? b : fmtNum(num(b)));
          return s.slice(0, 200);
        }
        if (e.op === "==" || e.op === "!=") { const eq = typeof a === "string" || typeof b === "string" ? a === b : num(a) === num(b); return e.op === "==" ? eq : !eq; }
        const x = num(a), y = num(b);
        switch (e.op) {
          case "+": return x + y; case "-": return x - y; case "*": return x * y;
          case "/": return y === 0 ? NaN : x / y; case "%": return y === 0 ? NaN : x % y;
          case "<": return x < y; case "<=": return x <= y; case ">": return x > y; case ">=": return x >= y;
        }
        return NaN;
      }
      case "call": return call(e);
    }
  }
  const named = (e: Extract<Expr, { k: "call" }>, i: number, name: string): Expr | undefined => e.args[i] ?? e.named[name];

  function call(e: Extract<Expr, { k: "call" }>): Val {
    const A = (i: number, name = ""): Val => { const x = named(e, i, name); return x ? ev(x) : NaN; };
    const has = (i: number, name = "") => !!named(e, i, name);
    const srcBuf = (key: string, v: Val) => { const a = arr(e, key); a[bar] = num(v); return a; };
    switch (e.name) {
      case "sma": { const s = srcBuf("s", A(0)); const n = len(e, A(1)); return window(s, n, (a, x) => a + x, 0) / n; }
      case "sum": { const s = srcBuf("s", A(0)); return window(s, len(e, A(1)), (a, x) => a + x, 0); }
      case "ema": { const s = srcBuf("s", A(0)); const n = len(e, A(1)); return ema(arr(e, "o"), s, n, 2 / (n + 1)); }
      case "rma": { const s = srcBuf("s", A(0)); const n = len(e, A(1)); return ema(arr(e, "o"), s, n, 1 / n); }
      case "wma": {
        const s = srcBuf("s", A(0)); const n = len(e, A(1)); if (bar + 1 < n) return NaN; let acc = 0; steps += n;
        for (let k = 0; k < n; k++) acc += s[bar - k] * (n - k);
        return acc / ((n * (n + 1)) / 2);
      }
      case "vwma": {
        const s = srcBuf("s", num(A(0)) * V[bar]); const n = len(e, A(1)); const vv = srcBuf("v", V[bar]);
        return window(s, n, (a, x) => a + x, 0) / window(vv, n, (a, x) => a + x, 0);
      }
      case "stdev": {
        const s = srcBuf("s", A(0)); const n = len(e, A(1)); const m = window(s, n, (a, x) => a + x, 0) / n;
        return Math.sqrt(window(s, n, (a, x) => a + (x - m) ** 2, 0) / n);
      }
      case "highest": case "lowest": {
        const one = e.args.length + Object.keys(e.named).length === 1;
        const s = srcBuf("s", one ? (e.name === "highest" ? H[bar] : L[bar]) : A(0)); const n = len(e, one ? A(0) : A(1));
        return e.name === "highest" ? window(s, n, Math.max, -Infinity) : window(s, n, Math.min, Infinity);
      }
      case "change": case "mom": { const s = srcBuf("s", A(0)); const n = has(1, "length") ? len(e, A(1, "length")) : 1; return bar >= n ? s[bar] - s[bar - n] : NaN; }
      case "roc": { const s = srcBuf("s", A(0)); const n = len(e, A(1)); return bar >= n && s[bar - n] ? (100 * (s[bar] - s[bar - n])) / s[bar - n] : NaN; }
      case "crossover": case "crossunder": case "cross": {
        const a = srcBuf("a", A(0)), b = srcBuf("b", A(1)); if (bar < 1) return false;
        const up = a[bar] > b[bar] && a[bar - 1] <= b[bar - 1], dn = a[bar] < b[bar] && a[bar - 1] >= b[bar - 1];
        return e.name === "crossover" ? up : e.name === "crossunder" ? dn : up || dn;
      }
      case "tr": return bar === 0 ? H[0] - L[0] : Math.max(H[bar] - L[bar], Math.abs(H[bar] - C[bar - 1]), Math.abs(L[bar] - C[bar - 1]));
      case "atr": {
        const n = len(e, A(0)); const t = srcBuf("s", bar === 0 ? H[0] - L[0] : Math.max(H[bar] - L[bar], Math.abs(H[bar] - C[bar - 1]), Math.abs(L[bar] - C[bar - 1])));
        return ema(arr(e, "o"), t, n, 1 / n);
      }
      case "rsi": {
        const s = srcBuf("s", A(0)); const n = len(e, A(1)); const d = bar > 0 ? s[bar] - s[bar - 1] : NaN;
        const g = srcBuf("g", Number.isNaN(d) ? NaN : Math.max(d, 0)), l = srcBuf("l", Number.isNaN(d) ? NaN : Math.max(-d, 0));
        const ag = ema(arr(e, "ag"), g, n, 1 / n), al = ema(arr(e, "al"), l, n, 1 / n);
        if (Number.isNaN(ag) || Number.isNaN(al)) return NaN;
        return al === 0 ? 100 : 100 - 100 / (1 + ag / al);
      }
      case "macd": case "macd_signal": case "macd_hist": {
        const s = srcBuf("s", A(0)); const f = has(1, "fast") ? len(e, A(1, "fast")) : 12, sl = has(2, "slow") ? len(e, A(2, "slow")) : 26;
        const line = ema(arr(e, "f"), s, f, 2 / (f + 1)) - ema(arr(e, "sl"), s, sl, 2 / (sl + 1));
        if (e.name === "macd") return line;
        const sg = has(3, "signal") ? len(e, A(3, "signal")) : 9; const lb = srcBuf("line", line);
        const sig = ema(arr(e, "sig"), lb, sg, 2 / (sg + 1));
        return e.name === "macd_signal" ? sig : line - sig;
      }
      case "bb_upper": case "bb_lower": {
        const s = srcBuf("s", A(0)); const n = has(1, "length") ? len(e, A(1, "length")) : 20; const k = has(2, "mult") ? num(A(2, "mult")) : 2;
        const m = window(s, n, (a, x) => a + x, 0) / n; const sd = Math.sqrt(window(s, n, (a, x) => a + (x - m) ** 2, 0) / n);
        return e.name === "bb_upper" ? m + k * sd : m - k * sd;
      }
      case "obv": { const o = arr(e, "o"); const p = bar > 0 ? o[bar - 1] : 0; const d = bar > 0 ? Math.sign(C[bar] - C[bar - 1]) : 0; o[bar] = (Number.isNaN(p) ? 0 : p) + d * V[bar]; return o[bar]; }
      case "stoch": {
        const n = len(e, A(0)); const h = srcBuf("h", H[bar]), l = srcBuf("l", L[bar]);
        const hi = window(h, n, Math.max, -Infinity), lo = window(l, n, Math.min, Infinity); return hi === lo ? NaN : (100 * (C[bar] - lo)) / (hi - lo);
      }
      case "cci": {
        const n = len(e, A(0)); const s = srcBuf("s", (H[bar] + L[bar] + C[bar]) / 3); const m = window(s, n, (a, x) => a + x, 0) / n;
        const md = window(s, n, (a, x) => a + Math.abs(x - m), 0) / n; return md ? (s[bar] - m) / (0.015 * md) : NaN;
      }
      case "barssince": {
        const c = srcBuf("c", truthy(A(0)) ? 1 : 0);
        for (let k = 0; k <= Math.min(bar, LIMITS.history); k++) { steps++; if (c[bar - k] === 1) return k; }
        return NaN;
      }
      case "valuewhen": {
        const c = srcBuf("c", truthy(A(0)) ? 1 : 0), s = srcBuf("s", A(1));
        for (let k = 0; k <= Math.min(bar, LIMITS.history); k++) { steps++; if (c[bar - k] === 1) return s[bar - k]; }
        return NaN;
      }
      case "abs": return Math.abs(num(A(0)));
      case "max": case "min": { const xs = e.args.map((x) => num(ev(x))); if (xs.some(Number.isNaN)) return NaN; return e.name === "max" ? Math.max(...xs) : Math.min(...xs); }
      case "round": { const d = has(1) ? Math.max(0, Math.min(8, Math.trunc(num(A(1))))) : 0; const f = 10 ** d; return Math.round(num(A(0)) * f) / f; }
      case "floor": return Math.floor(num(A(0))); case "ceil": return Math.ceil(num(A(0)));
      case "sqrt": return Math.sqrt(num(A(0))); case "log": return Math.log(num(A(0))); case "exp": return Math.exp(num(A(0)));
      case "pow": return Math.pow(num(A(0)), num(A(1))); case "sign": return Math.sign(num(A(0)));
      case "nz": { const v = A(0); return typeof v === "number" && Number.isNaN(v) ? (has(1) ? A(1) : 0) : v; }
      case "na": { const v = A(0); return typeof v === "number" && Number.isNaN(v); }
      case "str": { const v = A(0); return typeof v === "string" ? v : typeof v === "boolean" ? String(v) : fmtNum(v, has(1) ? num(A(1)) : 2); }
      case "input": {
        const def = A(0, "defval"); if (typeof def === "string") fail(e, "ورودی فقط عدد یا درست/نادرست می‌پذیرد");
        const t = has(1, "title") ? A(1, "title") : ""; const title = cleanText(typeof t === "string" && t ? t : `ورودی ${inputs.size + 1}`);
        const mn = has(2, "minval") ? num(A(2, "minval")) : undefined, mx = has(3, "maxval") ? num(A(3, "maxval")) : undefined;
        if (!inputs.has(title)) { if (inputs.size >= LIMITS.inputs) fail(e, "ورودی‌ها بیش از حد است"); inputs.set(title, { title, def: def as number | boolean, min: mn, max: mx }); }
        const o = opts.inputs?.[title];
        if (o === undefined || typeof o !== typeof def) return def;
        if (typeof o === "number") { if (!Number.isFinite(o)) return def; return Math.min(mx ?? Infinity, Math.max(mn ?? -Infinity, o)); }
        return o;
      }
      case "plot": {
        let p = plots.get(e.id);
        if (!p) {
          if (plots.size >= LIMITS.plots) fail(e, `حداکثر ${LIMITS.plots} نمودار`);
          const t = has(1, "title") ? A(1, "title") : ""; const c = has(2, "color") ? A(2, "color") : "";
          p = { title: cleanText(typeof t === "string" && t ? t : `نمودار ${plots.size + 1}`), color: typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c) ? c : PALETTE[plots.size % PALETTE.length], values: new Array(N).fill(NaN) };
          plots.set(e.id, p);
        }
        p.values[bar] = num(A(0, "series")); return NaN;
      }
      case "hline": {
        if (!hlines.has(e.id)) {
          const t = has(1, "title") ? A(1, "title") : ""; const c = has(2, "color") ? A(2, "color") : "";
          hlines.set(e.id, { value: num(A(0)), title: cleanText(typeof t === "string" ? t : ""), color: typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c) ? c : "#787b86" });
        }
        return NaN;
      }
      case "buy": case "sell": case "exit": {
        if (signals.length >= LIMITS.signals) fail(e, "سیگنال‌ها بیش از حد است");
        const l = has(0, "id") ? A(0, "id") : ""; signals.push({ bar, kind: e.name, label: cleanText(typeof l === "string" ? l : "") }); return NaN;
      }
      case "alert": {
        if (truthy(A(0))) { if (alerts.length >= LIMITS.alerts) fail(e, "هشدارها بیش از حد است"); const m = has(1, "message") ? A(1, "message") : ""; alerts.push({ bar, msg: cleanText(typeof m === "string" ? m : "") }); }
        return NaN;
      }
      case "security": { const f = has(1) ? A(1) : "close"; return other(e, (e.args[0] as { v: string }).v.toUpperCase(), typeof f === "string" ? f : "close"); }
      case "indicator": case "strategy": case "study": return NaN;
    }
    return fail(e, `تابع «${e.name}» وجود ندارد`);
  }

  function exec(list: Stmt[]): void {
    for (const s of list) {
      if (++steps > maxSteps) fail(s, "اسکریپت از سقف محاسبه گذشت (حلقه‌ی طولانی یا محاسبه‌ی سنگین)");
      switch (s.k) {
        case "decl": {
          if (s.persist) { if (inited.has(s.id)) break; inited.add(s.id); }
          vars.get(s.name)![bar] = ev(s.e); break;
        }
        case "set": {
          const v = vars.get(s.name)!; const x = ev(s.e);
          v[bar] = s.op === ":=" ? x : s.op === "+=" ? num(v[bar]) + num(x) : num(v[bar]) - num(x); break;
        }
        case "if": if (truthy(ev(s.c))) exec(s.then); else if (s.else) exec(s.else); break;
        case "for": {
          const from = num(ev(s.from)), to = num(ev(s.to)), by = s.by ? num(ev(s.by)) : from <= to ? 1 : -1;
          if (!Number.isFinite(from) || !Number.isFinite(to) || !by || !Number.isFinite(by)) fail(s, "حدود حلقه نامعتبر است");
          if (Math.abs((to - from) / by) > 10_000) fail(s, "حلقه بیش از ۱۰٬۰۰۰ دور");
          const v = vars.get(s.name)!;
          for (let i = from; by > 0 ? i <= to : i >= to; i += by) {
            v[bar] = i;
            try { exec(s.body); } catch (x) { if (x === BRK) break; if (x === CONT) continue; throw x; }
          }
          break;
        }
        case "break": throw BRK;
        case "continue": throw CONT;
        case "expr": ev(s.e); break;
      }
    }
  }

  for (bar = 0; bar < N; bar++) {
    for (const [name, v] of vars) v[bar] = prog.persist.has(name) && bar > 0 ? v[bar - 1] : NaN;
    exec(prog.ast);
  }
  return { plots: [...plots.values()], hlines: [...hlines.values()], signals, alerts, inputs: [...inputs.values()], steps };
}

/** Parse errors as a list the editor can show; [] when the script compiles. */
export function check(src: string): { line: number; col: number; message: string }[] {
  try { compile(src); return []; } catch (e) {
    if (e instanceof ScriptError) return [{ line: e.line, col: e.col, message: e.message }];
    return [{ line: 0, col: 0, message: "خطای ناشناخته در تحلیل اسکریپت" }];
  }
}
