// What the alert forms share (the alerts page and the panel beside the chart).
import type { AlertKind } from "./eval";
import { PORTFOLIO_KINDS, TSE_KINDS } from "./eval";
import { GOLD_ITEMS } from "../market/gold";

export const PATTERNS: [string, string][] = [["hammer", "چکش"], ["invhammer", "چکش معکوس"], ["bull_engulf", "پوشای صعودی"], ["bear_engulf", "پوشای نزولی"], ["morning", "ستاره‌ی صبحگاهی"], ["evening", "ستاره‌ی شامگاهی"],
  ["piercing", "نفوذی"], ["darkcloud", "ابر سیاه"], ["soldiers", "سه سرباز سفید"], ["crows", "سه کلاغ سیاه"], ["doji", "دوجی"], ["shooting", "ستاره‌ی دنباله‌دار"], ["hanging", "مرد آویزان"]];
export const OPS: Record<string, string> = { cross_above: "قطع رو به بالا", cross_below: "قطع رو به پایین", above: "بالاتر از", below: "پایین‌تر از" };
export const NO_VALUE: AlertKind[] = ["queue_buy", "queue_sell", "limit_up", "limit_down", "line", "pattern", "script", "codal", "screener"];
/** A typed number: Persian digits and thousands separators allowed. */
export const num = (s: string) => Number(String(s).replace(/[٬,]/g, "").replace(/٫/g, ".").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
export const isPercent = (k: AlertKind) => k.startsWith("pct") || k.startsWith("bubble") || PORTFOLIO_KINDS.includes(k) || k === "spread" || k === "funding";
export const unitOf = (k: AlertKind) => isPercent(k) ? "درصد" : k.endsWith("flow_above") ? "میلیارد تومان" : k === "volume_spike" ? "چند برابر میانگین" : k === "option_expiry" ? "روز مانده"
  : k === "in_range" ? "کف بازه" : k === "indicator" ? "مقدار" : "قیمت";
/** Does this kind make sense for the symbol? (The server checks again.) */
export function kindOk(k: AlertKind, symbol: string, tse: boolean) {
  if (symbol.startsWith("=")) return ["cross_above", "cross_below", "in_range", "pct_up", "pct_down"].includes(k);
  if (k.startsWith("bubble")) return GOLD_ITEMS.some((g) => g.symbol === symbol);
  if (TSE_KINDS.includes(k) || ["limit_up", "limit_down", "codal", "option_expiry"].includes(k)) return tse;
  if (k === "funding") return symbol.endsWith("USDT");
  return true;
}
