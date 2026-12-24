// Messenger bot replies (spec §16): price, chart link and help. Low-sensitivity only: nothing about any account
// is ever answered here; sensitive actions are sent to the app.
import { INSTRUMENTS, findInstrument } from "../market/instruments";
import { getQuote } from "../market/registry";
import { normalizeFa } from "../fmt";

const SITE = (process.env.PUBLIC_URL || "").replace(/\/$/, "");
export const HELP = ["نماگر — قیمت سریع بازار", "", "نام یا نماد را بفرستید، مثلاً: دلار، سکه، طلا، تتر، BTC، فولاد", "/price نماد — قیمت", "/chart نماد — لینک چارت", "/help — همین راهنما", "", "برای هشدار و حساب کاربری از برنامه استفاده کنید."].join("\n");
const ALIAS: Record<string, string> = { "دلار": "USDIRT", "یورو": "EURIRT", "تتر": "USDTIRT", "سکه": "SEKKEH", "طلا": "GERAM18", "انس": "XAUUSD", "بیتکوین": "BTCUSDT", "بیت‌کوین": "BTCUSDT", "اتریوم": "ETHUSDT", "نقره": "XAGUSD", BTC: "BTCUSDT", ETH: "ETHUSDT" };

/** Resolve free text to a symbol: alias, exact id, coin + USDT, or a name match. */
export function resolve(q: string, extra: { symbol: string; name: string }[] = []): string | null {
  const s = normalizeFa(q.trim()).replace(/^\/(price|chart|p)(@\w+)?\s*/i, ""); if (!s || s.length > 40) return null;
  const up = s.toUpperCase();
  // own keys only: "constructor" is not a symbol
  const alias = [s, up].find((k) => Object.hasOwn(ALIAS, k)); if (alias) return ALIAS[alias];
  if (findInstrument(up) && !up.startsWith("TSE_")) return up;
  if (INSTRUMENTS.some((i) => i.symbol === `${up}USDT`)) return `${up}USDT`;
  const byName = INSTRUMENTS.find((i) => normalizeFa(i.nameFa).split(/[\s—/(]/)[0] === s) ?? INSTRUMENTS.find((i) => normalizeFa(i.nameFa).includes(s));
  if (byName) return byName.symbol;
  const tse = extra.find((x) => normalizeFa(x.name) === s); return tse ? tse.symbol : null;
}
const nf = (n: number, d: number) => n.toLocaleString("fa-IR", { maximumFractionDigits: d });
export async function reply(text: string, extra: { symbol: string; name: string }[] = []): Promise<string> {
  const t = text.trim();
  if (/^\/(start|help)(@\w+)?$/i.test(t) || t === "راهنما") return HELP;
  const sym = resolve(t, extra); if (!sym) return "این نماد را پیدا نکردم. /help را بفرستید.";
  const inst = findInstrument(sym)!;
  if (/^\/chart/i.test(t)) return `${inst.nameFa}\n${SITE}/chart/${sym}`;
  const q = await getQuote(sym).catch(() => null); if (!q) return `قیمت ${inst.nameFa} الان در دسترس نیست.`;
  const d = q.last >= 1000 ? 0 : q.last >= 10 ? 2 : 4; const unit = inst.quote === "IRT" ? " تومان" : inst.quote === "USD" ? " دلار" : ` ${inst.quote}`;
  return `${inst.nameFa}\n${nf(q.last, d)}${unit}  (${q.changePct >= 0 ? "+" : ""}${nf(q.changePct, 2)}٪)\n${q.freshness === "live" ? "لحظه‌ای" : q.freshness === "eod" ? "پایان روز" : "با تأخیر"}\n${SITE}/symbols/${sym}`;
}
