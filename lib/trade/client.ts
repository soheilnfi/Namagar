// Web-app side: the only way the web app touches trading. It never sees exchange credentials after sending them.
import { signRpc, type Op } from "./rpc";
export const tradeConfigured = () => !!process.env.TRADE_SERVICE_TOKEN;
export class TradeCallError extends Error { constructor(m: string, public status: number) { super(m); } }
export async function tradeCall<T = unknown>(op: Op, userId: number, args: Record<string, unknown> = {}, meta: { ip?: string } = {}): Promise<T> {
  const token = process.env.TRADE_SERVICE_TOKEN; if (!token) throw new TradeCallError("سرویس معاملات پیکربندی نشده است", 503);
  const body = JSON.stringify({ op, userId, args, ip: meta.ip ?? null }); const ts = String(Date.now());
  let r: Response;
  try { r = await fetch(process.env.TRADE_SERVICE_URL ?? "http://127.0.0.1:3310/rpc", { method: "POST", headers: { "content-type": "application/json", "x-ts": ts, "x-sig": signRpc(token, ts, body) }, body, signal: AbortSignal.timeout(20_000) }); }
  catch { throw new TradeCallError("سرویس معاملات در دسترس نیست", 503); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new TradeCallError(j.error ?? "خطای سرویس معاملات", r.status); return j as T;
}
