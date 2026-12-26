import { describe, expect, it, vi, beforeEach } from "vitest";
import { DEFAULT_PLANS } from "../lib/billing/plans";

const state = vi.hoisted(() => ({ free: true, subs: [] as Record<string, unknown>[] }));
vi.mock("../lib/server/settings", async (orig) => ({ ...(await orig<object>()), getSetting: async (k: string) => (k === "billing" ? { freeForAll: state.free, periods: [], vatPct: 0, gatewayOpen: true } : {}) }));
vi.mock("../lib/server/db", () => ({ db: { query: async (q: string) => ({ rows: /FROM subscriptions/.test(q) ? state.subs : [] }) } }));

import { SETTINGS } from "../lib/server/settings";
import { channelAllowed, openLimits, PAID_CHANNELS } from "../lib/billing/entitlements";
import { guestLimits, userPlan } from "../lib/billing/server";
import { FREE_FAQ, whileFree } from "../lib/server/faqs";
import { freeLabel } from "../lib/shell/nav";
import { FREE_PRICING, PAGES } from "../lib/seo/pages";

const [free, , pro, premium] = DEFAULT_PLANS;
beforeEach(() => { state.free = true; state.subs = []; });

describe("free for everyone", () => {
  it("is on by default", () => expect(SETTINGS.billing.freeForAll).toBe(true));
  it("takes the most generous value of each limit, whichever plan has it", () => {
    expect(openLimits(DEFAULT_PLANS)).toEqual(premium.limits);
    expect(openLimits([premium, { limits: { ...free.limits, alerts: 900 } }])).toEqual({ ...premium.limits, alerts: 900 });
    expect(free.limits.alerts).toBe(3); // the plans themselves are left alone
  });
  it("gives a user without a subscription every limit and every channel", async () => {
    const p = await userPlan(1);
    expect(p).toMatchObject({ id: "free", expiresAt: null, open: true, limits: premium.limits });
    for (const c of [...PAID_CHANNELS, "push", "inapp"]) expect(channelAllowed(c, p), c).toBe(true);
    expect(await guestLimits()).toEqual(premium.limits);
  });
  it("keeps a subscription visible underneath", async () => {
    state.subs = [{ user_id: 1, plan: "pro", expires_at: new Date("2030-01-01"), org: false }];
    expect(await userPlan(1)).toMatchObject({ id: "pro", expiresAt: new Date("2030-01-01"), limits: premium.limits });
  });
  it("goes back to the plans when it is switched off", async () => {
    state.free = false; const p = await userPlan(1);
    expect(p).toMatchObject({ id: "free", open: false, limits: free.limits });
    for (const c of [...PAID_CHANNELS, "push"]) expect(channelAllowed(c, p), c).toBe(false);
    expect(await guestLimits()).toEqual(free.limits);
    state.subs = [{ user_id: 1, plan: "pro", expires_at: new Date("2030-01-01"), org: false }];
    expect((await userPlan(1)).limits).toEqual(pro.limits);
  });
  it("replaces the answers about buying with one current answer", () => {
    const row = (category: string, q: string) => ({ id: 5, category, q, a: "…" });
    const out = whileFree([row("اشتراک", "چطور اشتراک بخرم؟"), row("اشتراک و پرداخت", "تفاوت پلن‌ها چیست؟"), row("شروع کار", FREE_FAQ.q), row("هشدارها", "هشدار چیست؟")]);
    expect(out.map((x) => x.q)).toEqual([FREE_FAQ.q, "هشدار چیست؟"]); expect(out[0]).toBe(FREE_FAQ);
  });
  it("relabels only the default subscription link", () => {
    expect(freeLabel({ href: "/pricing", fa: "اشتراک" }).fa).toBe("همه‌چیز رایگان");
    expect(freeLabel({ href: "/pricing", fa: "نام مدیر" }).fa).toBe("نام مدیر");
  });
  it("has a search title and description that fit", () => {
    expect(`${FREE_PRICING.title} | نماگر`.length).toBeLessThanOrEqual(60);
    expect(FREE_PRICING.description.length).toBeGreaterThanOrEqual(80); expect(FREE_PRICING.description.length).toBeLessThanOrEqual(160);
    expect(Object.values(PAGES).map((x) => x.description)).not.toContain(FREE_PRICING.description);
  });
});
