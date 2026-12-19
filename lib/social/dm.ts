// Direct-message rules (spec §12): strangers get a daily cap, links outside the allow-list are refused,
// blocked pairs cannot write, and new accounts get less room. Pure helpers here; the route does the DB work.
import { scan } from "./moderation";

export type DmCheck = { ok: true } | { ok: false; error: string };
/** Body check: anything the public filter blocks, plus any outside link (links are the usual phishing route). */
export function dmBody(body: string): DmCheck {
  const t = body.trim(); if (!t) return { ok: false, error: "پیام خالی است" };
  if (t.length > 2000) return { ok: false, error: "پیام حداکثر ۲۰۰۰ نویسه" };
  const v = scan(t);
  if (v.action === "block") return { ok: false, error: v.message ?? "این پیام مجاز نیست" };
  if (v.flags.includes("link")) return { ok: false, error: "پیوند به سایت‌های بیرونی در پیام خصوصی مجاز نیست" };
  return { ok: true };
}
/** How many new conversations with strangers a sender may open per day. */
export const strangerCap = (cap: number, ageDays: number) => (ageDays < 7 ? Math.min(cap, 2) : cap);
/** In a thread the other side has not answered yet, a stranger may send only a few messages. */
export const UNANSWERED_MAX = 3;
export const pair = (x: number, y: number): [number, number] => (x < y ? [x, y] : [y, x]);
