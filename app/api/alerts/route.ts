import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { GROUPS, KIND_FA } from "@/lib/alerts/eval";
import { Body, validate, checkChannels } from "@/lib/alerts/validate";
import { userPlan } from "@/lib/billing/server";
import { alertsOverPlan } from "@/lib/billing/entitlements";
import { watch } from "@/lib/tse/server";
import { CHANNEL_FA, userChannels } from "@/lib/server/channels";
import { getSetting } from "@/lib/server/settings";

const COLS = "id,symbol,kind,value::float8 AS value,note,repeat,cooldown_sec,expires_at,channels,active,paused,group_name,params,portfolio_id,last_fired_at,created_at";
export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await syncInstruments();
  const r = await db.query(`SELECT ${COLS} FROM alerts WHERE user_id=$1 ORDER BY group_name NULLS LAST, created_at DESC`, [u.id]);
  const plan = await userPlan(u.id);
  if (r.rows.some((a) => a.symbol.startsWith("TSE_"))) await watch().catch(() => null); // fills stock names
  for (const a of r.rows) { a.id = Number(a.id); a.name = a.portfolio_id ? "پرتفوی" : a.kind === "screener" ? "فیلتر بازار" : findInstrument(a.symbol)?.nameFa ?? a.symbol; }
  const over = alertsOverPlan(r.rows.filter((a) => a.active && !a.paused).map((a) => ({ id: a.id, user_id: u.id, kind: a.kind })), new Map([[u.id, plan]]));
  for (const a of r.rows) a.overPlan = over.has(a.id);
  const ch = await userChannels(u.id);
  return NextResponse.json({ alerts: r.rows, limit: plan.limits.alerts, plan: plan.id, open: plan.open, push: plan.limits.pushAlerts, groups: GROUPS, kindFa: KIND_FA,
    channels: { ready: ch.ready, configured: ch.configured, fa: CHANNEL_FA, links: ch.links, emailVerified: ch.emailVerified, phone: !!ch.phone }, prefs: ch.prefs });
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر است: " + (p.error.issues[0]?.path.join(".") ?? ""));
  const a = p.data; const v = await validate(u.id, a); if ("error" in v) return bad(v.error);
  const chErr = await checkChannels(u.id, a.channels); if (chErr) return bad(chErr, 402);
  const minCd = (await getSetting("alerts")).minCooldownMin; const plan = await userPlan(u.id);
  // limit check and insert in one statement, so parallel requests cannot pass the cap
  const r = await db.query(
    `INSERT INTO alerts(user_id,symbol,kind,value,note,repeat,cooldown_sec,expires_at,channels,params,group_name,portfolio_id)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12 WHERE (SELECT count(*) FROM alerts WHERE user_id=$1 AND active) < $13 RETURNING id`,
    [u.id, v.symbol, a.kind, a.value, a.note, a.repeat, Math.max(minCd, a.cooldownMin) * 60, a.expiresDays ? new Date(Date.now() + a.expiresDays * 864e5) : null, a.channels,
      JSON.stringify(a.params), a.group || null, a.portfolioId ?? null, plan.limits.alerts]);
  if (!r.rows[0]) return bad(`سقف هشدار فعال ${plan.scope} ${plan.limits.alerts} است`, 402);
  return NextResponse.json({ id: Number(r.rows[0].id) });
}
