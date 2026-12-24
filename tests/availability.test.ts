// Regression cases for the billing, trading and availability findings of the security audit (the pure parts).
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { parseFeed } from "../lib/news/rss";
import { toGrid } from "../lib/tse/fundamental";
import { reply, resolve as symbolOf } from "../lib/bots/commands";
import { createBackoff, createDispatcher } from "../lib/alerts/dispatch";
import { alertsOverPlan, channelAllowed } from "../lib/billing/entitlements";
import { judgedBars, resolve } from "../lib/social/outcome";
import { DEFAULT_PLANS } from "../lib/billing/plans";
import type { Candle } from "../lib/market/types";

const free = { expiresAt: null, limits: DEFAULT_PLANS[0].limits };

describe("an ended subscription", () => {
  it("stops paid channels and the alerts past the free cap", () => {
    expect(["sms", "call", "email", "telegram", "push"].some((c) => channelAllowed(c, free))).toBe(false);
    expect(channelAllowed("webhook", free)).toBe(true);
    const alerts = [5, 1, 4, 2, 3].map((id) => ({ id, user_id: 9, kind: "price" }));
    expect([...alertsOverPlan(alerts, new Map([[9, free]]))].sort()).toEqual([4, 5]);
  });
});
describe("feeds and reports from outside", () => {
  it("parses a hostile feed quickly and a normal one correctly", () => {
    const t = Date.now();
    for (const junk of ["<item ", "<title>", "<![CDATA[", "<", 'href="']) parseFeed(`<item><title>${junk.repeat(200_000)}</item>`.padEnd(2_000_000, junk));
    parseFeed("<item ".repeat(400_000)); parseFeed("<item><title>x &#99999999; y</title><link>https://a.test/</link></item>");
    expect(Date.now() - t).toBeLessThan(4000);
    expect(parseFeed('<rss><item><title><![CDATA[دلار <b>گران</b> شد]]></title><link>https://a.test/1</link></item></rss>')[0].title).toBe("دلار گران شد");
    expect(parseFeed('<feed><entry><title>t</title><link rel="alternate" href="https://a.test/2"/></entry></feed>')[0].link).toBe("https://a.test/2");
  });
  it("ignores impossible columns in a statement", () => {
    const g = toGrid([{ rowSequence: 1, columnSequence: 1, colSpan: 1e9, value: "x", cellGroupName: "Header" }, { rowSequence: 2, columnSequence: 1e9, value: 1, cellGroupName: "Body" },
      { rowSequence: 3, columnSequence: 1, value: "فروش", cellGroupName: "Body" }, { rowSequence: 3, columnSequence: 2, value: "10", cellGroupName: "Body" }]);
    expect(g).toEqual({ head: [], rows: [{ label: "فروش", values: [10] }] });
  });
  it("answers a chat word that is an object property", async () => {
    for (const w of ["constructor", "toString", "__proto__"]) { expect(symbolOf(w)).toBeNull(); expect(await reply(w)).toContain("پیدا نکردم"); }
  });
});
describe("alert delivery", () => {
  it("lets a hanging receiver delay its own owner only", async () => {
    const d = createDispatcher(2); const done: string[] = [];
    d.push("webhook:1", () => new Promise(() => {})); d.push("webhook:1", async () => done.push("1b"));
    d.push("webhook:2", async () => done.push("2a")); d.push("webhook:3", async () => done.push("3a"));
    await new Promise((r) => setTimeout(r, 20));
    expect(done).toEqual(["2a", "3a"]);
  });
  it("leaves a failing receiver alone for a while", () => {
    let now = 0; const b = createBackoff(() => now);
    b.record(1, false); b.record(1, false); expect(b.paused(1)).toBe(false);
    b.record(1, false); expect(b.paused(1)).toBe(true);
    now += 5 * 60_000 + 1; expect(b.paused(1)).toBe(false);
  });
});
describe("idea outcome", () => {
  const bar = (t: number, h: number, l: number): Candle => ({ t, o: 100, h, l, c: 100, v: 1 });
  const day = 86400, created = day + 36_000; // published ten hours into the second day
  const coarse = [bar(0, 101, 99), bar(day, 130, 99), bar(2 * day, 105, 95)];
  const at = (fine: Candle[]) => resolve("long", 100, 120, 90, created, 9 * day, judgedBars(coarse, day, fine, 60, created, 9 * day, 3 * day), 3 * day);
  it("does not count a high made before publication", () => {
    expect(at([]).status).toBe("open");
    expect(at([bar(created - 60, 130, 99), bar(created, 104, 99)]).status).toBe("open");
    expect(at([bar(created - 60, 101, 99), bar(created + 60, 125, 99)]).status).toBe("target");
  });
  it("skips the first interval when minute bars start too late to show it whole", () => {
    expect(at([bar(created + 3600, 125, 99)]).status).toBe("open");
  });
});
describe("flags in the middleware", () => {
  it("are fetched from the server's own address, whatever the request claims", async () => {
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => { seen.push(String(url)); return Response.json({ off: [], maintenance: { enabled: true, message: "m", readOnly: false } }); });
    const { middleware } = await import("../middleware");
    const res = await middleware(new NextRequest("https://evil.test/api/market", { headers: { "x-forwarded-proto": "https" } }));
    expect(seen).toEqual(["http://127.0.0.1:3300/api/flags"]); expect(res?.status).toBe(503);
    vi.unstubAllGlobals();
  });
});
