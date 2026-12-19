import { describe, it, expect } from "vitest";
import { shouldFire, type AlertRow } from "@/lib/alerts/eval";
import { priceOf, DEFAULT_PLANS } from "@/lib/billing/plans";
const PER = [{ months: 1, fa: "", discount: 0 }, { months: 3, fa: "", discount: 0.1 }, { months: 12, fa: "", discount: 0.2 }];
const priceToman = (p: string, m: number) => priceOf(DEFAULT_PLANS, PER, p, m);
const monthly = (id: string) => DEFAULT_PLANS.find((x) => x.id === id)!.monthlyToman;

const base: AlertRow = { kind: "cross_above", value: 100, repeat: false, cooldownSec: 60, expiresAt: null, lastFiredAt: null, lastPrice: 99 };
describe("alerts", () => {
  it("fires on an upward cross only", () => {
    expect(shouldFire(base, { price: 100, changePct: 0 }, 1000)).toBe(true);
    expect(shouldFire({ ...base, lastPrice: 101 }, { price: 102, changePct: 0 }, 1000)).toBe(false);
    expect(shouldFire({ ...base, lastPrice: null }, { price: 102, changePct: 0 }, 1000)).toBe(false);
  });
  it("cross below", () => { expect(shouldFire({ ...base, kind: "cross_below", lastPrice: 101 }, { price: 99, changePct: 0 }, 0)).toBe(true); });
  it("respects cooldown and expiry", () => {
    expect(shouldFire({ ...base, lastFiredAt: 990 }, { price: 100, changePct: 0 }, 1000)).toBe(false);
    expect(shouldFire({ ...base, expiresAt: 500 }, { price: 100, changePct: 0 }, 1000)).toBe(false);
  });
  it("percent and bubble", () => {
    expect(shouldFire({ ...base, kind: "pct_down", value: 3 }, { price: 1, changePct: -3.2 }, 0)).toBe(true);
    expect(shouldFire({ ...base, kind: "bubble_below", value: 2 }, { price: 1, changePct: 0, bubblePct: 1.5 }, 0)).toBe(true);
    expect(shouldFire({ ...base, kind: "bubble_above", value: 2 }, { price: 1, changePct: 0 }, 0)).toBe(false);
  });
});
describe("billing", () => {
  it("server-side prices with period discount", () => {
    expect(priceToman("basic", 1)).toBe(149_000);
    expect(priceToman("basic", 12)).toBe(1_430_000);
    expect(priceToman("free", 1)).toBeNull();
    expect(priceToman("pro", 7)).toBeNull();
  });
});

import { newExpiry } from "@/lib/billing/activate";
describe("subscription expiry", () => {
  const now = new Date("2026-01-01T00:00:00Z"); const day = 864e5;
  it("new subscription starts now", () => { expect(newExpiry(now, null, "basic", 1).getTime()).toBe(now.getTime() + 30 * day); });
  it("same plan extends from current expiry", () => {
    const cur = { plan: "basic" as const, expiresAt: new Date(now.getTime() + 10 * day) };
    expect(newExpiry(now, cur, "basic", 1).getTime()).toBe(now.getTime() + 40 * day);
  });
  it("upgrade converts unused value pro-rata", () => {
    const cur = { plan: "basic" as const, expiresAt: new Date(now.getTime() + 30 * day) };
    const days = (newExpiry(now, cur, "pro", 1, monthly).getTime() - now.getTime()) / day;
    expect(days).toBeCloseTo(30 + (30 * 149_000) / 349_000);
  });
});
