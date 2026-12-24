// Machine access to the platform: developer API keys, webhooks, exchange connections, the trading halt switch, AI usage, push.
// Secrets never leave the database here: no key hash, no webhook secret, no exchange credential is selected.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
import { notify } from "@/lib/server/social";
import { tradeCall, tradeConfigured, TradeCallError } from "@/lib/trade/client";
import { fillDays, maskUrl } from "@/lib/admin/integrations";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const like = (q: string) => `%${q.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`;
const num = <T extends Record<string, unknown>>(r: T, ...keys: string[]): T => { const o: Record<string, unknown> = { ...r }; for (const k of keys) if (o[k] != null) o[k] = Number(o[k]); return o as T; };
const day = (d: unknown) => (d instanceof Date ? new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString() : String(d)).slice(0, 10);

export async function GET(req: NextRequest) {
  const s = await staff(req, "integrations"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams; const q = (sp.get("q") ?? "").trim().slice(0, 80); const state = sp.get("keys") ?? "active";
  const kw = [state === "revoked" ? "k.revoked_at IS NOT NULL" : state === "all" ? "TRUE" : "k.revoked_at IS NULL"]; const ka: unknown[] = [];
  if (q) { ka.push(like(q)); kw.push("(lower(k.name) LIKE $1 OR lower(k.prefix) LIKE $1 OR lower(u.email) LIKE $1 OR lower(u.display_name) LIKE $1)"); }

  const [keys, keyTotals, hooks, ai, aiTop, push, today] = await Promise.all([
    db.query(`SELECT k.id,k.name,k.prefix,k.scopes,k.ips,k.created_at,k.last_used_at,k.revoked_at,u.id AS uid,u.display_name AS owner,u.email,
      coalesce((SELECT sum(count) FROM api_usage a WHERE a.key_id=k.id AND a.day > current_date - 30),0)::int AS used30,
      coalesce((SELECT count FROM api_usage a WHERE a.key_id=k.id AND a.day = current_date),0)::int AS today
      FROM api_keys k JOIN users u ON u.id=k.user_id WHERE ${kw.join(" AND ")} ORDER BY k.last_used_at DESC NULLS LAST, k.id DESC LIMIT 300`, ka).then((r) => r.rows.map((x) => num(x, "id", "uid"))),
    db.query(`SELECT (SELECT count(*) FROM api_keys WHERE revoked_at IS NULL)::int AS active, (SELECT count(*) FROM api_keys WHERE revoked_at IS NOT NULL)::int AS revoked,
      (SELECT count(DISTINCT user_id) FROM api_keys WHERE revoked_at IS NULL)::int AS owners,
      coalesce((SELECT sum(count) FROM api_usage WHERE day = current_date),0)::int AS today, coalesce((SELECT sum(count) FROM api_usage WHERE day > current_date - 30),0)::int AS d30`).then((r) => r.rows[0]),
    db.query(`SELECT w.id,w.url,w.last_status,w.created_at,u.id AS uid,u.display_name AS owner,u.email FROM webhooks w JOIN users u ON u.id=w.user_id ORDER BY w.id DESC LIMIT 300`)
      .then((r) => r.rows.map((x) => ({ ...num(x, "id", "uid"), url: maskUrl(x.url) }))),
    db.query(`SELECT day, sum(requests)::int AS requests, sum(tokens)::bigint AS tokens, count(*)::int AS users FROM ai_usage WHERE day > current_date - 30 GROUP BY day ORDER BY day`).then((r) => r.rows),
    db.query(`SELECT u.id AS uid,u.display_name AS owner,u.email,sum(a.requests)::int AS requests,sum(a.tokens)::bigint AS tokens,max(a.day) AS last FROM ai_usage a JOIN users u ON u.id=a.user_id
      WHERE a.day > current_date - 30 GROUP BY u.id ORDER BY tokens DESC LIMIT 15`).then((r) => r.rows.map((x) => ({ ...num(x, "uid", "tokens"), last: day(x.last) }))),
    db.query(`SELECT count(*)::int AS n, count(DISTINCT user_id)::int AS users, (SELECT count(*) FROM push_subscriptions WHERE created_at > now()-interval '7 days')::int AS d7 FROM push_subscriptions`).then((r) => r.rows[0]),
    db.query("SELECT current_date AS d").then((r) => day(r.rows[0].d)),
  ]);
  const aiDays = fillDays(ai.map((r) => ({ day: day(r.day), requests: r.requests as number, tokens: Number(r.tokens), users: r.users as number })), 30, today, (d) => ({ day: d, requests: 0, tokens: 0, users: 0 }));

  // The trade tables can live in a separate database (TRADE_DATABASE_URL). Then they are simply not here: say so instead of failing the page.
  const trade = await Promise.all([
    db.query(`SELECT c.id,c.adapter,c.label,c.level,c.status,c.last_error,c.last_sync_at,c.created_at,c.user_id AS uid,u.display_name AS owner,u.email,
      (SELECT count(*) FROM trade_orders o WHERE o.connection_id=c.id)::int AS orders, (SELECT count(*) FROM trade_orders o WHERE o.connection_id=c.id AND o.status IN ('pending','open','partial'))::int AS open
      FROM trade_connections c LEFT JOIN users u ON u.id=c.user_id ORDER BY (c.status='revoked'), c.id DESC LIMIT 300`).then((r) => r.rows.map((x) => num(x, "id", "uid"))),
    db.query(`SELECT f.name,f.value,f.changed_at,u.display_name AS by FROM trade_flags f LEFT JOIN users u ON u.id=f.changed_by ORDER BY f.name`).then((r) => r.rows),
    db.query(`SELECT (SELECT count(*) FROM trade_orders WHERE created_at > now()-interval '24 hours')::int AS orders24, (SELECT count(*) FROM trade_orders WHERE status IN ('pending','open','partial'))::int AS open,
      (SELECT count(*) FROM trade_orders WHERE status IN ('rejected','error') AND created_at > now()-interval '24 hours')::int AS failed24`).then((r) => r.rows[0]),
  ]).then(([connections, flags, stats]) => ({ connections, flags, stats }), () => null);

  return NextResponse.json({
    keys, keyTotals, hooks, ai: aiDays, aiTop, push,
    trade, tradeConfigured: tradeConfigured(), canHalt: s.role === "admin",
    halted: !!trade?.flags.find((f) => f.name === "halt_all")?.value,
  });
}

const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("revokeKey"), id: z.number().int().positive(), reason: z.string().trim().max(300).default("") }),
  z.object({ act: z.literal("deleteHook"), id: z.number().int().positive(), reason: z.string().trim().max(300).default("") }),
  z.object({ act: z.literal("halt"), value: z.boolean() }),
]);

export async function POST(req: NextRequest) {
  const s = await staff(req, "integrations"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const d = p.data;

  if (d.act === "revokeKey") {
    // same statement the owner's own "revoke" runs; a revoked key stays in the table for its usage history
    const k = (await db.query("UPDATE api_keys SET revoked_at=now() WHERE id=$1 AND revoked_at IS NULL RETURNING id,user_id,name,prefix", [d.id])).rows[0];
    if (!k) return bad("کلید پیدا نشد یا قبلاً باطل شده", 404);
    await notify(Number(k.user_id), `کلید API «${k.name}» توسط پشتیبانی باطل شد${d.reason ? `: ${d.reason}` : ""}`, "/developers");
    await adminLog(s, "apikey.revoke", `user:${k.user_id}`, { key: Number(k.id), name: k.name, prefix: k.prefix }, { revoked: true, reason: d.reason });
    return NextResponse.json({ ok: true });
  }

  if (d.act === "deleteHook") {
    const w = (await db.query("DELETE FROM webhooks WHERE id=$1 RETURNING id,user_id,url,last_status", [d.id])).rows[0];
    if (!w) return bad("پیدا نشد", 404);
    await notify(Number(w.user_id), `وب‌هوک شما توسط پشتیبانی حذف شد${d.reason ? `: ${d.reason}` : ""}`, "/developers");
    await adminLog(s, "webhook.delete", `user:${w.user_id}`, { url: maskUrl(w.url), last_status: w.last_status }, { deleted: true, reason: d.reason });
    return NextResponse.json({ ok: true });
  }

  // The platform-wide stop. Same rule and same call as /api/trade: only the admin role, and only through the trade service.
  if (s.role !== "admin") return bad("فقط مدیر کل", 403);
  const before = (await db.query("SELECT value FROM trade_flags WHERE name='halt_all'").catch(() => ({ rows: [] as { value: boolean }[] }))).rows[0]?.value ?? false;
  try { await tradeCall("setGlobalHalt", s.id, { value: d.value }, { ip: s.ip }); }
  catch (e) { return bad((e as Error).message, e instanceof TradeCallError ? e.status : 503); }
  await adminLog(s, d.value ? "trade.halt" : "trade.resume", "trade:halt_all", { value: before }, { value: d.value });
  return NextResponse.json({ ok: true, halted: d.value });
}
