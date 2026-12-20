// Validation shared by the alert API routes.
import { z } from "zod";
import { TIMEFRAMES } from "../market/types";
import { db } from "../server/db";
import { findInstrument } from "../market/instruments";
import { syncInstruments } from "../market/instrumentsServer";
import { GOLD_ITEMS } from "../market/gold";
import { ALERT_KINDS, TSE_KINDS, PORTFOLIO_KINDS } from "./eval";
import { userPlan } from "../billing/server";
import { parseFormula, symbolsOf } from "../chart/formula";
import { byId } from "../chart/library";
import { CHANNELS, CHANNEL_FA, userChannels } from "../server/channels";
import { owned } from "../portfolio/server";

const Point = z.object({ t: z.number().finite(), p: z.number().finite() });
const Params = z.object({
  hi: z.number().finite().optional(),                                                  // in_range
  ind: z.string().max(30).optional(), p: z.record(z.string(), z.number().finite()).optional(), line: z.number().int().min(0).max(5).optional(),
  tf: z.enum(TIMEFRAMES as unknown as [string, ...string[]]).optional(), op: z.enum(["above", "below", "cross_above", "cross_below"]).optional(), target: z.enum(["value", "price"]).optional(),
  a: z.union([Point, z.string().max(20)]).optional(), b: z.union([Point, z.string().max(20)]).optional(),   // line points, or spread providers
  kinds: z.array(z.string().max(30)).max(20).optional(), keyword: z.string().max(60).optional(), scriptId: z.string().max(40).optional(), screenerId: z.string().uuid().optional(),
}).strict();
export const Body = z.object({
  symbol: z.string().max(80), kind: z.enum(ALERT_KINDS), value: z.number().finite().default(0), params: Params.default({}),
  note: z.string().max(300).default(""), repeat: z.boolean().default(false), group: z.string().trim().max(40).optional(),
  cooldownMin: z.number().int().min(1).max(7 * 1440).default(60), expiresDays: z.number().int().min(1).max(365).optional(),
  channels: z.array(z.enum(CHANNELS)).min(1).max(9).default(["inapp"]), portfolioId: z.string().uuid().optional(),
});
/** Checks that the alert makes sense for its symbol and kind; returns the stored symbol or an error. */
export async function validate(userId: number, a: z.infer<typeof Body>): Promise<{ symbol: string } | { error: string }> {
  await syncInstruments();
  if (PORTFOLIO_KINDS.includes(a.kind)) { if (!a.portfolioId || !(await owned(userId, a.portfolioId))) return { error: "پرتفوی را انتخاب کنید" }; return { symbol: "PORTFOLIO" }; }
  if (a.kind === "screener") {
    if (!a.params.screenerId || !(await db.query("SELECT 1 FROM saved_screeners WHERE id=$1 AND user_id=$2", [a.params.screenerId, userId])).rowCount) return { error: "فیلتر ذخیره‌شده را انتخاب کنید" };
    const n = (await db.query("SELECT count(*)::int n FROM alerts WHERE user_id=$1 AND kind='screener' AND active", [userId])).rows[0].n;
    const cap = Math.max(1, Math.min(10, (await userPlan(userId)).limits.screenerSaved)); // live screeners are costly: capped per plan
    if (n >= cap) return { error: `حداکثر ${cap} هشدار فیلتر فعال در اشتراک شما` };
    return { symbol: "SCREENER" };
  }
  let symbol: string;
  if (a.symbol.startsWith("=")) { // ratio or spread of assets, e.g. =SEKKEH/GERAM18
    try { const syms = [...symbolsOf(parseFormula(a.symbol))]; if (syms.length > 4 || syms.some((s) => !findInstrument(s))) return { error: "نمادهای فرمول شناخته نشد" }; } catch (e) { return { error: (e as Error).message }; }
    if (!["cross_above", "cross_below", "in_range", "pct_up", "pct_down"].includes(a.kind)) return { error: "برای فرمول فقط هشدار قیمتی ممکن است" };
    symbol = "=" + a.symbol.slice(1).toUpperCase().replace(/\s+/g, "");
  } else { const inst = findInstrument(a.symbol); if (!inst) return { error: "نماد ناشناخته است" }; symbol = inst.symbol; }
  const inst = findInstrument(symbol); const tse = !!inst?.sources.some((x) => x.provider === "tsetmc");
  const p = a.params;
  if (a.kind.startsWith("bubble") && !GOLD_ITEMS.some((g) => g.symbol === symbol)) return { error: "هشدار حباب فقط برای سکه و طلا است" };
  if ((TSE_KINDS.includes(a.kind) || a.kind === "limit_up" || a.kind === "limit_down" || a.kind === "codal") && !tse) return { error: "این هشدار فقط برای نمادهای بورس تهران است" };
  if (a.kind === "option_expiry" && !tse) return { error: "سررسید فقط برای آپشن‌های بورس تهران است" };
  if (a.kind === "in_range" && p.hi == null) return { error: "سقف بازه را وارد کنید" };
  if (a.kind === "indicator" && (!p.ind || !byId.has(p.ind) || !p.op)) return { error: "اندیکاتور و شرط را انتخاب کنید" };
  if (a.kind === "line" && (typeof p.a !== "object" || typeof p.b !== "object")) return { error: "دو نقطه‌ی خط لازم است" };
  if (a.kind === "script" && !(p.scriptId && (await db.query("SELECT 1 FROM scripts WHERE id=$1 AND user_id=$2", [p.scriptId, userId])).rowCount)) return { error: "اسکریپت پیدا نشد" };
  if (a.kind === "spread" && (inst?.sources.length ?? 0) < 2) return { error: "این نماد فقط یک منبع دارد" };
  if (a.kind === "funding" && !inst?.sources.some((x) => x.provider === "binance")) return { error: "نرخ فاندینگ فقط برای رمزارزهای بایننس است" };
  if (a.kind === "volume_spike" && !(a.value >= 1.2)) return { error: "ضریب حجم باید دست‌کم ۱٫۲ باشد" };
  return { symbol };
}
export async function checkChannels(userId: number, channels: string[]) {
  const plan = await userPlan(userId); const ch = await userChannels(userId);
  if (channels.includes("push") && !plan.limits.pushAlerts) return "اعلان مرورگر در اشتراک پایه و بالاتر است";
  const paid = !!plan.expiresAt;
  if (!paid && channels.some((c) => ["sms", "call", "email", "telegram", "bale", "eitaa"].includes(c))) return "کانال‌های بیرونی (پیامک، ایمیل، پیام‌رسان) در اشتراک‌های پولی است";
  const missing = channels.filter((c) => !["inapp", "push", "webhook"].includes(c) && !ch.ready[c as keyof typeof ch.ready]);
  if (missing.length) return `اول این کانال‌ها را وصل و تأیید کنید: ${missing.map((c) => CHANNEL_FA[c as keyof typeof CHANNEL_FA]).join("، ")}`;
  return null;
}
