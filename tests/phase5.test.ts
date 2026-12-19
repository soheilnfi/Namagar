import { describe, it, expect, beforeAll } from "vitest";
import { code, verify, base32, unbase32 } from "../lib/server/totp";
import { checkOrder, trigger, automationPnl, DEFAULT_SETTINGS } from "../lib/trade/risk";
import { signRpc, verifyRpc } from "../lib/trade/rpc";

describe("TOTP (RFC 6238)", () => {
  const secret = Buffer.from("12345678901234567890");
  it("matches the RFC test vectors (last 6 digits)", () => {
    expect(code(secret, Math.floor(59 / 30))).toBe("287082");
    expect(code(secret, Math.floor(1111111109 / 30))).toBe("081804");
    expect(code(secret, Math.floor(1234567890 / 30))).toBe("005924");
  });
  it("accepts ±1 step and Persian digits, rejects others", () => {
    const now = 1_700_000_000_000; const s = Math.floor(now / 30000);
    expect(verify(secret, code(secret, s - 1), now)).toBe(s - 1);
    expect(verify(secret, code(secret, s).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]), now)).toBe(s);
    expect(verify(secret, code(secret, s + 3), now)).toBeNull();
    expect(verify(secret, "12345", now)).toBeNull();
  });
  it("base32 round trip", () => { const b = Buffer.from("hello world 123"); expect(unbase32(base32(b)).equals(b)).toBe(true); });
});

describe("pre-trade risk checks", () => {
  const S = DEFAULT_SETTINGS; const ctx = { automated: false, confirmed: false, halted: false };
  it("passes a normal order", () => expect(checkOrder({ side: "buy", type: "market", qty: 0.01 }, 50000, "USDT", S, ctx)).toEqual({ ok: true, value: 500, needsConfirm: false }));
  it("asks for confirmation above the threshold, not for automation", () => {
    expect(checkOrder({ side: "buy", type: "market", qty: 0.05 }, 50000, "USDT", S, ctx)).toMatchObject({ ok: true, needsConfirm: true });
    expect(checkOrder({ side: "buy", type: "market", qty: 0.05 }, 50000, "USDT", S, { ...ctx, confirmed: true })).toMatchObject({ needsConfirm: false });
    expect(checkOrder({ side: "buy", type: "market", qty: 0.05 }, 50000, "USDT", S, { ...ctx, automated: true })).toMatchObject({ needsConfirm: false });
  });
  it("refuses over the cap, fat fingers, sell-only buys, halts and locks", () => {
    expect(checkOrder({ side: "buy", type: "market", qty: 1 }, 50000, "USDT", S, ctx).ok).toBe(false);
    expect(checkOrder({ side: "buy", type: "limit", qty: 0.01, price: 40000 }, 50000, "USDT", S, ctx).ok).toBe(false);
    expect(checkOrder({ side: "buy", type: "limit", qty: 0.01, price: 48000 }, 50000, "USDT", S, ctx).ok).toBe(true);
    expect(checkOrder({ side: "buy", type: "market", qty: 0.01 }, 50000, "USDT", { ...S, sell_only: true }, ctx).ok).toBe(false);
    expect(checkOrder({ side: "sell", type: "market", qty: 0.01 }, 50000, "USDT", { ...S, sell_only: true }, ctx).ok).toBe(true);
    expect(checkOrder({ side: "sell", type: "market", qty: 0.01 }, 50000, "USDT", S, { ...ctx, halted: true }).ok).toBe(false);
    expect(checkOrder({ side: "sell", type: "market", qty: 0.01 }, 50000, "USDT", { ...S, automation_halted: true }, { ...ctx, automated: true }).ok).toBe(false);
    expect(checkOrder({ side: "sell", type: "market", qty: 0.01 }, 50000, "USDT", { ...S, locked_until: new Date(Date.now() + 60000).toISOString() }, ctx).ok).toBe(false);
    expect(checkOrder({ side: "sell", type: "market", qty: -1 }, 50000, "USDT", S, ctx).ok).toBe(false);
  });
});

describe("conditional triggers", () => {
  it("stop and take for a long position (sell side)", () => {
    expect(trigger("stop", "sell", 95, { trigger: 96 }).fire).toBe(true);
    expect(trigger("stop", "sell", 97, { trigger: 96 }).fire).toBe(false);
    expect(trigger("take", "sell", 110, { trigger: 110 }).fire).toBe(true);
    expect(trigger("stop", "buy", 105, { trigger: 104 }).fire).toBe(true);
  });
  it("trailing stop follows the high and fires on the pullback", () => {
    let t = trigger("trailing", "sell", 100, { trailPct: 5 }); expect(t).toEqual({ fire: false, extreme: 100 });
    t = trigger("trailing", "sell", 120, { trailPct: 5, extreme: t.extreme }); expect(t.extreme).toBe(120);
    expect(trigger("trailing", "sell", 115, { trailPct: 5, extreme: 120 }).fire).toBe(false);
    expect(trigger("trailing", "sell", 114, { trailPct: 5, extreme: 120 }).fire).toBe(true);
  });
  it("automation P&L counts open positions at the last price", () => {
    expect(automationPnl([{ symbol: "X", side: "buy", qty: 2, price: 100 }, { symbol: "X", side: "sell", qty: 1, price: 90 }], () => 80)).toBe(-200 + 90 + 80);
  });
});

describe("signed calls to the trade service", () => {
  it("accepts a fresh signature once, refuses replay, tamper, stale and wrong key", () => {
    const tok = "x".repeat(40); const body = '{"op":"orders"}'; const ts = String(Date.now());
    const sig = signRpc(tok, ts, body);
    expect(verifyRpc(tok, ts, sig, body)).toBe(true);
    expect(verifyRpc(tok, ts, sig, body)).toBe(false);
    const ts2 = String(Date.now() + 1); expect(verifyRpc(tok, ts2, signRpc(tok, ts2, body), body + " ")).toBe(false);
    const old = String(Date.now() - 60_000); expect(verifyRpc(tok, old, signRpc(tok, old, body), body)).toBe(false);
    const ts3 = String(Date.now() + 2); expect(verifyRpc(tok, ts3, signRpc("y".repeat(40), ts3, body), body)).toBe(false);
  });
});

describe("credential envelope", () => {
  beforeAll(() => { process.env.TRADE_MASTER_KEY = Buffer.alloc(32, 7).toString("base64"); });
  it("round-trips and is bound to its connection", async () => {
    const { sealCred, openCred } = await import("../lib/trade/envelope");
    const b = sealCred({ token: "abc" }, "conn:1");
    expect(openCred(b, "conn:1")).toEqual({ token: "abc" });
    expect(() => openCred(b, "conn:2")).toThrow();
    const t = Buffer.from(b); t[t.length - 1] ^= 1; expect(() => openCred(t, "conn:1")).toThrow();
    expect(b.includes(Buffer.from("abc"))).toBe(false);
  });
});
