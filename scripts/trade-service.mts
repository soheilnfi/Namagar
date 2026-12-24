// Trade service: a separate process that alone holds TRADE_MASTER_KEY and exchange credentials.
// Listens on 127.0.0.1 (in Docker: an internal network with no published port); every call must be signed with TRADE_SERVICE_TOKEN. Also runs the order sync,
// conditional-order and daily-loss loops.
import { beat } from "../lib/server/health.ts";
import { createServer } from "node:http";
import * as S from "../lib/trade/service";
import * as X from "../lib/trade/extras.ts";
import { verifyRpc, OPS, type Op } from "../lib/trade/rpc";
import { runAlgos } from "../lib/trade/algo";

const token = process.env.TRADE_SERVICE_TOKEN ?? "";
if (token.length < 32) { console.error("TRADE_SERVICE_TOKEN must be at least 32 characters"); process.exit(1); }
// fail fast if the master key is missing or malformed
try { (await import("../lib/trade/envelope")).sealCred({}, "selftest"); } catch (e) { console.error((e as Error).message); process.exit(1); }

const n = (v: unknown) => Number(v);
const handlers: Record<Op, (u: number, a: any, ip?: string) => Promise<unknown>> = {
  overview: (u) => S.overview(u),
  connect: (u, a, ip) => S.connect(u, a, ip),
  disconnect: (u, a, ip) => S.disconnect(u, n(a.id), ip),
  balances: (u, a) => S.balances(u, n(a.id)),
  place: (u, a, ip) => S.place(u, { connectionId: n(a.connectionId), symbol: String(a.symbol), side: a.side === "sell" ? "sell" : "buy", type: a.type === "limit" ? "limit" : "market", qty: n(a.qty), price: a.price == null ? undefined : n(a.price), tif: ["day", "gtc", "date"].includes(a.tif) ? a.tif : "gtc", expiresAt: a.expiresAt, clientId: a.clientId, confirmed: !!a.confirmed, origin: "user" }, ip),
  cancel: (u, a, ip) => S.cancel(u, String(a.id), ip),
  orders: (u, a) => S.orders(u, n(a.limit ?? 100)),
  addConditional: (u, a, ip) => S.addConditional(u, { connectionId: n(a.connectionId), symbol: String(a.symbol), kind: a.kind, side: a.side === "buy" ? "buy" : "sell", qty: n(a.qty), trigger: a.trigger == null ? undefined : n(a.trigger), trailPct: a.trailPct == null ? undefined : n(a.trailPct), limitPrice: a.limitPrice ? n(a.limitPrice) : undefined, oco: a.oco, note: a.note }, ip),
  cancelConditional: (u, a, ip) => S.cancelConditional(u, n(a.id), ip),
  conditionals: (u) => S.conditionals(u),
  kill: (u, _a, ip) => S.kill(u, ip),
  saveSettings: (u, a, ip) => S.saveSettings(u, a, ip),
  events: (u, a) => S.events(u, n(a.limit ?? 100)),
  sessionOpened: (u, _a, ip) => S.sessionOpened(u, ip ?? "?"),
  setGlobalHalt: (u, a) => S.setGlobalHalt(u, !!a.value),
  erase: (u, _a, ip) => S.erase(u, ip),
  algo: (u, a, ip) => import("../lib/trade/algo").then((m) => m.algoOp(u, a, ip)),
  basket: (u, a, ip) => X.basket(u, a as never, ip),
  schedule: (u, a) => X.schedule(u, a as never),
};

createServer((req, res) => {
  const send = (code: number, body: unknown) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method !== "POST" || req.url !== "/rpc") return send(404, { error: "not found" });
  let raw = ""; req.on("data", (c) => { raw += c; if (raw.length > 64_000) req.destroy(); });
  req.on("end", async () => {
    if (!verifyRpc(token, req.headers["x-ts"] as string, req.headers["x-sig"] as string, raw)) return send(401, { error: "bad signature" });
    let m: { op: Op; userId: number; args: unknown; ip: string | null };
    try { m = JSON.parse(raw); } catch { return send(400, { error: "bad json" }); }
    if (!OPS.includes(m.op) || !Number.isInteger(m.userId) || m.userId <= 0) return send(400, { error: "bad op" });
    try { send(200, await handlers[m.op](m.userId, m.args ?? {}, m.ip ?? undefined)); }
    catch (e) { const te = e instanceof S.TradeError; if (!te) console.error(m.op, e); send(te ? (e as S.TradeError).code : 500, { error: te ? (e as Error).message : "خطای داخلی سرویس معاملات" }); }
  });
}).listen(Number(process.env.TRADE_PORT ?? 3310), process.env.TRADE_HOST ?? "127.0.0.1", () => console.log(`trade service on ${process.env.TRADE_HOST ?? "127.0.0.1"}:${process.env.TRADE_PORT ?? 3310}`));

// loops: never overlap with themselves
const loop = (name: string, ms: number, fn: () => Promise<unknown>) => { let busy = false; setInterval(async () => { if (busy) return; busy = true; try { await fn(); await beat(`trade-${name}`, true, null, Math.ceil(ms / 1000)); } catch (e) { console.warn(name, (e as Error).message); await beat(`trade-${name}`, false, (e as Error).message, Math.ceil(ms / 1000)); } finally { busy = false; } }, ms); };
loop("sync", 4000, S.syncOrders);
loop("conditionals", 3000, S.runConditionals);
loop("daily-loss", 60_000, S.checkDailyLoss);
loop("algo", 15_000, runAlgos);
loop("twap", 5000, X.runSchedules);
