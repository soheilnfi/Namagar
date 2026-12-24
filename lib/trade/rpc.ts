// Signed calls between the web app and the trade service. Both sides share TRADE_SERVICE_TOKEN; a call is
// accepted within 30 s of its timestamp and only once.
import { createHmac, timingSafeEqual } from "node:crypto";
export const OPS = ["overview", "connect", "disconnect", "balances", "place", "cancel", "orders", "addConditional", "cancelConditional", "conditionals", "kill", "saveSettings", "events", "sessionOpened", "setGlobalHalt", "algo", "basket", "schedule", "erase"] as const;
export type Op = (typeof OPS)[number];
export const signRpc = (token: string, ts: string, body: string) => createHmac("sha256", token).update(`${ts}.${body}`).digest("hex");
const seen = new Map<string, number>();
export function verifyRpc(token: string, ts: string | undefined, sig: string | undefined, body: string, now = Date.now()) {
  if (!token || !ts || !sig || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Math.abs(now - Number(ts)) > 30_000) return false;
  const want = Buffer.from(signRpc(token, ts, body), "hex"); if (!timingSafeEqual(want, Buffer.from(sig, "hex"))) return false;
  for (const [k, t] of seen) if (now - t > 60_000) seen.delete(k);
  if (seen.has(sig)) return false; seen.set(sig, now); return true;
}
