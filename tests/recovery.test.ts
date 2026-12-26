import { describe, expect, it, vi, beforeEach } from "vitest";

const st = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], q: [] as { sql: string; args: unknown[] }[], verifyEmail: true, mail: [] as string[] }));
vi.mock("../lib/server/db", () => ({ db: { query: async (sql: string, args: unknown[] = []) => { st.q.push({ sql, args }); return { rows: st.rows, rowCount: st.rows.length }; } } }));
vi.mock("../lib/server/settings", async (orig) => ({ ...(await orig<object>()), getSetting: async () => ({ verifyEmail: st.verifyEmail, smsLogin: true }) }));
vi.mock("../lib/server/channels", () => ({ configured: () => ({ email: true }), sendEmail: async (_to: string, _s: string, t: string) => { st.mail.push(t); return true; } }));

import { linkBase, mailReset, takeRecovery } from "../lib/server/recovery";
import { needsProof } from "../lib/server/proof";
beforeEach(() => { st.rows = []; st.q = []; st.mail = []; st.verifyEmail = true; });

describe("address in recovery emails", () => {
  it("never comes from the request in production", () => {
    expect(linkBase("https://evil.example", { NODE_ENV: "production" })).toBeNull();
    expect(linkBase("https://evil.example", { NODE_ENV: "production", PUBLIC_URL: "https://site.example/" })).toBe("https://site.example");
    expect(linkBase("http://localhost:3300", { NODE_ENV: "development" })).toBe("http://localhost:3300");
  });
});
describe("recovery mail", () => {
  it("sends nothing for an unknown address", async () => { await mailReset("no@x.test", "https://s.example"); expect(st.mail).toEqual([]); expect(st.q).toHaveLength(1); });
  it("stores only a hash and keeps the token behind #", async () => {
    st.rows = [{ id: 1 }]; await mailReset("a@x.test", "https://s.example");
    const token = /https:\/\/s\.example\/reset#([\w-]{43})\n/.exec(st.mail[0])![1];
    expect(JSON.stringify(st.q)).not.toContain(token);
  });
  it("allows three requests an hour for one target and leaves others alone", () => {
    expect([1, 2, 3, 4].map(() => takeRecovery("a@x.test", true))).toEqual([true, true, true, false]);
    expect(takeRecovery("b@x.test", true)).toBe(true);
  });
});
describe("features that wait for a proved address", () => {
  it("hold back an account with neither email nor phone proved, unless the switch is off", async () => {
    expect(await needsProof(1)).toBe(true);
    st.rows = [{}]; expect(await needsProof(1)).toBe(false);
    st.rows = []; st.verifyEmail = false; expect(await needsProof(1)).toBe(false);
  });
});
