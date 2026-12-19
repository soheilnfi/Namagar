// Nobitex (Iranian crypto exchange) adapter. OFF until TRADE_NOBITEX_ENABLED=1: it has not been exercised
// against the live API yet, and the API answers only from Iranian IPs, so it must run on the Iranian server.
// Check every endpoint and field against the current Nobitex API docs before enabling.
import type { Adapter, Conn, Fill, Market } from "../types";

const BASE = process.env.NOBITEX_API ?? "https://api.nobitex.ir";
const MARKETS: Market[] = [
  ...["BTC", "ETH", "SOL", "BNB", "XRP", "TON"].map((b) => ({ symbol: `${b}USDT`, base: b, quote: "USDT" as const, market: "crypto" as const })),
  { symbol: "BTCIRT", base: "BTC", quote: "IRT", market: "crypto" },
  { symbol: "USDTIRT", base: "USDT", quote: "IRT", market: "crypto" },
];
const cur = (a: string) => (a === "IRT" ? "rls" : a.toLowerCase());
async function call(token: string, path: string, body: unknown) {
  const r = await fetch(BASE + path, { method: "POST", headers: { Authorization: `Token ${token}`, "content-type": "application/json", "user-agent": "TraderBot/Namagar" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.status !== "ok") throw new Error(j.message || j.code || `nobitex ${r.status}`); return j;
}
const mapStatus = (s: string): Fill["status"] => (s === "Done" ? "filled" : s === "Canceled" ? "canceled" : s === "Active" ? "open" : "open");

export const nobitex: Adapter = {
  id: "nobitex", name: "نوبیتکس", kind: "crypto",
  note: "توکن API از تنظیمات حساب نوبیتکس. نماگر هرگز برداشت انجام نمی‌دهد؛ توکنی بسازید که فقط معامله و مشاهده دارد.",
  ready: () => process.env.TRADE_NOBITEX_ENABLED === "1",
  credFields: [{ key: "token", label: "توکن API", secret: true }],
  markets: () => MARKETS,
  async validate(cred) {
    if (!/^[A-Za-z0-9]{20,80}$/.test(cred.token ?? "")) return { ok: false, error: "قالب توکن درست نیست" };
    try { await call(cred.token, "/users/wallets/list", {}); return { ok: true, hint: cred.token.slice(-4) }; } catch (e) { return { ok: false, error: `تأیید نشد: ${(e as Error).message}` }; }
  },
  async balances(c: Conn) {
    const j = await call(c.cred.token, "/users/wallets/list", {});
    return (j.wallets as { currency: string; balance: string; blockedBalance: string }[]).map((w) => ({ asset: w.currency === "rls" ? "IRT" : w.currency.toUpperCase(), free: (Number(w.balance) - Number(w.blockedBalance)) / (w.currency === "rls" ? 10 : 1), locked: Number(w.blockedBalance) / (w.currency === "rls" ? 10 : 1) })).filter((b) => b.free > 0 || b.locked > 0);
  },
  async place(c, o) {
    const m = MARKETS.find((x) => x.symbol === o.symbol)!; const toRial = m.quote === "IRT" ? 10 : 1;
    const j = await call(c.cred.token, "/market/orders/add", { type: o.side, execution: o.type, srcCurrency: cur(m.base), dstCurrency: cur(m.quote), amount: String(o.qty), ...(o.type === "limit" ? { price: String(o.price! * toRial) } : {}), clientOrderId: o.id.replace(/-/g, "").slice(0, 32) });
    const r = j.order; return { status: mapStatus(r.status), filledQty: Number(r.matchedAmount ?? 0), avgPrice: r.averagePrice ? Number(r.averagePrice) / toRial : null, fee: Number(r.fee ?? 0), exchangeId: String(r.id) };
  },
  async cancel(c, id) { await call(c.cred.token, "/market/orders/update-status", { order: Number(id), status: "canceled" }); },
  async status(c, id) { const r = (await call(c.cred.token, "/market/orders/status", { id: Number(id) })).order; const toRial = r.dstCurrency === "rls" ? 10 : 1; return { status: mapStatus(r.status), filledQty: Number(r.matchedAmount ?? 0), avgPrice: r.averagePrice ? Number(r.averagePrice) / toRial : null, fee: Number(r.fee ?? 0) }; },
};
