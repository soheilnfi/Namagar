// Best-effort converter from simple Pine Script (v4/v5) to Namagar Script. It covers the common subset
// (indicators, ta.* functions, inputs, plots, strategy.entry/close, alertcondition, tuple macd/bb) and
// lists everything it could not translate instead of guessing. The result is checked by our own parser.
// Pine Script is TradingView's language; this only reads the user's own text and keeps nothing.
import { check } from "./lang";

const DROP_NAMED = /\s*,\s*(linewidth|style|offset|display|editable|overlay|precision|tooltip|group|inline|confirm|step|options|linestyle|transp|trackprice|histbase|join|show_last|format|scale|max_bars_back|shorttitle|pyramiding|initial_capital|default_qty_type|default_qty_value|commission_type|commission_value|currency|calc_on_every_tick|process_orders_on_close|comment|qty|qty_percent|limit|stop|oca_name|oca_type|alert_message|when)\s*=\s*("[^"]*"|'[^']*'|[^,()]+(\([^()]*\))?)/g;

/** Index of the parenthesis that closes the one at `open`, or -1. */
function closing(s: string, open: number) {
  let d = 0; let q: string | null = null;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c; else if (c === "(") d++; else if (c === ")" && --d === 0) return i;
  }
  return -1;
}
function splitArgs(s: string) {
  const out: string[] = []; let d = 0, q: string | null = null, cur = "";
  for (const c of s) {
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    if (c === "(" || c === "[") d++; if (c === ")" || c === "]") d--;
    if (c === "," && d === 0) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** Replace every call `name(...)` in a line using f(args) → replacement text. */
function replaceCalls(line: string, name: string, f: (args: string[]) => string) {
  let i = 0;
  for (;;) {
    const at = line.indexOf(name + "(", i); if (at < 0) return line;
    if (at > 0 && /[\w.]/.test(line[at - 1])) { i = at + name.length; continue; }
    const end = closing(line, at + name.length); if (end < 0) return line;
    const rep = f(splitArgs(line.slice(at + name.length + 1, end)));
    line = line.slice(0, at) + rep + line.slice(end + 1); i = at + rep.length;
  }
}
const positional = (args: string[]) => args.filter((a) => !/^\w+\s*=[^=]/.test(a));
const namedArg = (args: string[], n: string) => args.find((a) => new RegExp(`^${n}\\s*=[^=]`).test(a))?.replace(/^\w+\s*=\s*/, "");

export function fromPine(src: string): { code: string; warnings: string[] } {
  const warnings: string[] = []; const out: string[] = [];
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  lines.forEach((raw, n) => {
    let line = raw.replace(/\t/g, "    ");
    const t = line.trim();
    if (t.startsWith("//@version") || t === "") { if (t === "") out.push(""); return; }
    if (t.startsWith("//")) { out.push(line); return; }
    const unsupported = (why: string) => { warnings.push(`خط ${n + 1}: ${why}`); out.push(line.replace(/^(\s*)/, "$1// پشتیبانی نمی‌شود: ")); };
    if (/=>/.test(t)) return unsupported("تابع تعریفی کاربر (=>)");
    if (/\b(array|matrix|map|label|line|box|table|polyline)\.\w+/.test(t)) return unsupported("آرایه، برچسب، خط یا جدول");
    if (/\b(barstate|syminfo|timeframe|strategy\.position_size|strategy\.opentrades|request\.financial|ticker)\b/.test(t)) return unsupported("متغیرهای سیستمی یا وضعیت پوزیشن");
    if (/^\s*(plotshape|plotchar|plotarrow|bgcolor|barcolor|fill|plotcandle|plotbar)\s*\(/.test(line)) return unsupported("شکل و رنگ‌آمیزی (فقط plot و hline)");
    // type keywords: `var float x = …`, `int len = …`
    line = line.replace(/^(\s*)(var\s+|varip\s+)?(?:float|int|bool|string|color)\s+([\p{L}_][\p{L}\p{N}_]*)\s*=/u, (_, ind, v, name) => `${ind}${v ? "var " : ""}${name} =`);
    line = line.replace(/^(\s*)varip\s+/, "$1var ");
    line = line.replace(DROP_NAMED, "");
    line = replaceCalls(line, "color.new", (a) => a[0] ?? "color.blue");
    line = line.replace(/color\.rgb\([^)]*\)/g, "color.blue");
    line = replaceCalls(line, "input.source", (a) => positional(a)[0] ?? "close");
    line = replaceCalls(line, "strategy.entry", (a) => {
      const id = positional(a)[0] ?? '""'; const dir = positional(a)[1] ?? namedArg(a, "direction") ?? "strategy.long";
      return /short/.test(dir) ? `sell(${id})` : `buy(${id})`;
    });
    line = replaceCalls(line, "strategy.order", (a) => (/short/.test(positional(a)[1] ?? "") ? `sell(${positional(a)[0] ?? '""'})` : `buy(${positional(a)[0] ?? '""'})`));
    line = replaceCalls(line, "strategy.close_all", () => "exit()");
    line = replaceCalls(line, "strategy.close", (a) => `exit(${positional(a)[0] ?? ""})`);
    line = replaceCalls(line, "strategy.exit", (a) => { warnings.push(`خط ${n + 1}: حد ضرر و حد سود strategy.exit به خروج ساده تبدیل شد`); return `exit(${positional(a)[0] ?? ""})`; });
    line = replaceCalls(line, "alertcondition", (a) => { const p = positional(a); return `alert(${p[0] ?? "false"}, ${namedArg(a, "message") ?? p[2] ?? p[1] ?? '""'})`; });
    // tuples
    const tuple = /^(\s*)\[\s*([^\]]+)\]\s*=\s*(ta\.)?(macd|bb)\((.*)\)\s*$/.exec(line);
    if (tuple) {
      const [, ind, names, , fn, argStr] = tuple; const ns = names.split(",").map((x) => x.trim()); const a = splitArgs(argStr);
      if (fn === "macd") {
        const [s, f = "12", sl = "26", sg = "9"] = a;
        const fns = ["macd", "macd_signal", "macd_hist"]; ns.forEach((nm, k) => { if (nm !== "_" && fns[k]) out.push(`${ind}${nm} = ${fns[k]}(${s}, ${f}, ${sl}${k ? `, ${sg}` : ""})`); });
      } else {
        const [s, l = "20", m = "2"] = a;
        const ex = [`sma(${s}, ${l})`, `bb_upper(${s}, ${l}, ${m})`, `bb_lower(${s}, ${l}, ${m})`]; ns.forEach((nm, k) => { if (nm !== "_" && ex[k]) out.push(`${ind}${nm} = ${ex[k]}`); });
      }
      return;
    }
    if (/^\s*\[/.test(line)) return unsupported("مقدار چندتایی (فقط macd و bb)");
    if (/\bta\.(supertrend|dmi|kc|pivothigh|pivotlow|sar|linreg|percentrank|correlation|median|mode)\b/.test(line)) return unsupported("این تابع هنوز در نماگراسکریپت نیست");
    out.push(line);
  });
  const code = out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  for (const e of check(code)) warnings.push(`خطای تبدیل در خط ${e.line}: ${e.message}`);
  return { code, warnings };
}
