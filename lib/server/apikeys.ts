// Public API keys (spec §16): shown once, stored only as a SHA-256 hash, scoped (data:read is separate
// from account:read), optionally restricted to IP addresses, revocable, rate-limited per key and per IP.
import { randomBytes, createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "./db";
import { limited, ip } from "./http";
import { userPlan } from "../billing/server";

export const SCOPES = ["data:read", "account:read"] as const;
export type Scope = (typeof SCOPES)[number];
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createKey(userId: number, name: string, scopes: Scope[], ips: string[], max: number) {
  const key = "nk_" + randomBytes(32).toString("base64url");
  const r = await db.query(`INSERT INTO api_keys(user_id,name,prefix,hash,scopes,ips) SELECT $1,$2,$3,$4,$5,$6
    WHERE (SELECT count(*) FROM api_keys WHERE user_id=$1 AND revoked_at IS NULL) < $7 RETURNING id`, [userId, name, key.slice(0, 10), sha(key), scopes, ips, max]);
  return r.rows[0] ? { id: Number(r.rows[0].id), key } : null;
}

/** IPv4 / IPv6 exact match, or IPv4 CIDR like 203.0.113.0/24. */
export function ipAllowed(addr: string, list: string[]) {
  if (!list.length) return true;
  const v4 = (s: string) => { const p = s.split(".").map(Number); return p.length === 4 && p.every((x) => x >= 0 && x <= 255) ? ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0 : null; };
  const a = addr.replace(/^::ffff:/, "");
  return list.some((rule) => {
    const [base, bits] = rule.split("/");
    if (!bits) return base === a;
    const x = v4(a), b = v4(base), n = Number(bits); if (x == null || b == null || !(n >= 0 && n <= 32)) return false;
    const mask = n === 0 ? 0 : (~0 << (32 - n)) >>> 0; return (x & mask) === (b & mask);
  });
}

export type ApiCaller = { userId: number; keyId: number; scopes: string[] };
const err = (status: number, error: string, headers?: Record<string, string>) => NextResponse.json({ error }, { status, headers });

/** Wrap a v1 handler: authenticate the key, check its scope, IP list and rate limit, count usage. */
export function api(scope: Scope, handler: (req: NextRequest, c: ApiCaller) => Promise<NextResponse | Response>) {
  return async (req: NextRequest) => {
    const addr = ip(req);
    if (limited(`apiip:${addr}`, 600, 60_000)) return err(429, "too many requests from this address", { "Retry-After": "60" });
    const m = /^Bearer\s+(nk_[A-Za-z0-9_-]{20,80})$/.exec(req.headers.get("authorization") || "");
    if (!m) return err(401, "missing or malformed API key (Authorization: Bearer nk_…)");
    const r = await db.query("SELECT id,user_id,scopes,ips FROM api_keys WHERE hash=$1 AND revoked_at IS NULL", [sha(m[1])]);
    const k = r.rows[0]; if (!k) return err(401, "invalid or revoked API key");
    if (!k.scopes.includes(scope)) return err(403, `this key lacks the ${scope} scope`);
    if (!ipAllowed(addr, k.ips)) return err(403, "this key is not allowed from your IP address");
    const { limits } = await userPlan(Number(k.user_id));
    // keys made under a bigger plan stop working past the current one's count (the oldest stay)
    const older = (await db.query("SELECT count(*)::int AS n FROM api_keys WHERE user_id=$1 AND revoked_at IS NULL AND id <= $2", [k.user_id, k.id])).rows[0].n;
    if (older > limits.apiKeys) return err(403, "this key is beyond the number of keys your plan allows");
    if (limited(`apikey:${k.id}`, limits.apiPerMin, 60_000)) return err(429, `rate limit: ${limits.apiPerMin} requests per minute`, { "Retry-After": "60" });
    db.query("INSERT INTO api_usage(key_id,day,count) VALUES($1,current_date,1) ON CONFLICT (key_id,day) DO UPDATE SET count=api_usage.count+1", [k.id]).catch(() => 0);
    db.query("UPDATE api_keys SET last_used_at=now() WHERE id=$1 AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute')", [k.id]).catch(() => 0);
    try {
      const res = await handler(req, { userId: Number(k.user_id), keyId: Number(k.id), scopes: k.scopes });
      res.headers.set("Cache-Control", "no-store"); res.headers.set("X-RateLimit-Limit", String(limits.apiPerMin));
      return res;
    } catch (e) { return err(502, (e as Error).message.slice(0, 200)); }
  };
}
