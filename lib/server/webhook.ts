// Outgoing webhooks (spec §16). Requests go only to public HTTPS addresses: the host is resolved first
// and private, loopback, link-local, carrier-grade NAT and multicast ranges are refused, redirects are
// not followed, and the body is signed with HMAC-SHA256 so the receiver can verify it came from us.
import { lookup } from "node:dns/promises";
import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { db } from "./db";
import { seal, open } from "./crypto";

export function privateAddr(a: string): boolean {
  const ip = a.replace(/^::ffff:/i, "");
  if (isIP(ip) === 4) {
    const [x, y] = ip.split(".").map(Number);
    return x === 0 || x === 10 || x === 127 || (x === 100 && y >= 64 && y <= 127) || (x === 169 && y === 254) || (x === 172 && y >= 16 && y <= 31)
      || (x === 192 && y === 168) || (x === 192 && y === 0) || (x === 198 && (y === 18 || y === 19)) || x >= 224;
  }
  const l = ip.toLowerCase();
  return l === "::" || l === "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe8") || l.startsWith("fe9") || l.startsWith("fea") || l.startsWith("feb") || l.startsWith("ff") || l.startsWith("64:ff9b");
}

export async function checkUrl(raw: string): Promise<string | null> {
  let u: URL; try { u = new URL(raw); } catch { return "نشانی نامعتبر است"; }
  if (u.protocol !== "https:") return "فقط نشانی https پذیرفته می‌شود";
  if (u.username || u.password) return "نشانی نباید نام کاربری و گذرواژه داشته باشد";
  if (u.port && u.port !== "443") return "فقط درگاه ۴۴۳";
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) return "نشانی داخلی پذیرفته نمی‌شود";
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) return "دامنه پیدا نشد";
  if (addrs.some((a) => privateAddr(a.address))) return "نشانی به شبکه‌ی داخلی اشاره می‌کند";
  return null;
}

export const sign = (secret: string, ts: string, body: string) => createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");

export async function saveWebhook(userId: number, url: string) {
  const secret = "whsec_" + randomBytes(24).toString("base64url");
  await db.query(`INSERT INTO webhooks(user_id,url,secret) VALUES($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET url=EXCLUDED.url, secret=EXCLUDED.secret, last_status=NULL`, [userId, url, seal(secret, `wh:${userId}`)]);
  return secret;
}

/** Deliver one event. Re-checks the address at send time (DNS can change after the URL was saved). */
export async function deliver(userId: number, event: string, data: unknown): Promise<string> {
  const w = (await db.query("SELECT url,secret FROM webhooks WHERE user_id=$1", [userId])).rows[0]; if (!w) return "no webhook";
  const bad = await checkUrl(w.url);
  let status: string;
  if (bad) status = `blocked: ${bad}`;
  else {
    const body = JSON.stringify({ event, data, sentAt: new Date().toISOString() }); const ts = String(Math.floor(Date.now() / 1000));
    try {
      const r = await fetch(w.url, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(5000), headers: { "Content-Type": "application/json", "User-Agent": "Namagar-Webhook/1", "X-Namagar-Timestamp": ts, "X-Namagar-Signature": `sha256=${sign(open<string>(w.secret, `wh:${userId}`), ts, body)}` }, body });
      status = `${r.status}`;
    } catch (e) { status = `error: ${(e as Error).name}`; }
  }
  await db.query("UPDATE webhooks SET last_status=$2 WHERE user_id=$1", [userId, `${new Date().toISOString()} ${status}`]);
  return status;
}
