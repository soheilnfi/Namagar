// Alert worker (spec §8): evaluates active alerts every 10 s and delivers.
// Run as its own process: `npm run alerts`. Single instance; uses row locks so a
// second copy would not double-fire. Candle, Codal and portfolio data are cached per tick.
import { db } from "../lib/server/db.ts";
import { beat } from "../lib/server/health.ts";
import { snapshots } from "../lib/alerts/snapshot.ts";
import { shouldFire, KIND_FA, type AlertKind, type Snapshot } from "../lib/alerts/eval.ts";
import { indicatorCheck, lineCross, patternCheck, volumeSpike, portfolioMetrics, render, type IndicatorParams, type Result } from "../lib/alerts/advanced.ts";
import { pushToUser } from "../lib/server/push.ts";
import { deliver } from "../lib/server/webhook.ts";
import { deliverExternal, pollBots } from "../lib/server/channels.ts";
import { createBackoff, createDispatcher } from "../lib/alerts/dispatch.ts";
import { pollNews } from "../lib/news/poll.ts";
import { publishDue } from "../lib/learn/publish.ts";
import { findInstrument, tseCode } from "../lib/market/instruments.ts";
import { syncInstruments } from "../lib/market/instrumentsServer.ts";
import { userPlans } from "../lib/billing/server.ts";
import { alertsOverPlan, channelAllowed } from "../lib/billing/entitlements.ts";
import { getSeries, providerLast } from "../lib/market/registry.ts";
import { codal, options } from "../lib/tse/server.ts";
import { getScript } from "../lib/server/scripts.ts";
import { compile, run } from "../lib/script/lang.ts";
import { getTxs } from "../lib/portfolio/server.ts";
import { positions } from "../lib/portfolio/calc.ts";
import { TIMEFRAMES, type Candle, type Timeframe } from "../lib/market/types.ts";
import { prepare, run as runScreener } from "../lib/screener/server.ts";

const fmt = (n: number) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 }).format(n);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TFS: string[] = TIMEFRAMES;
type Row = { id: string; user_id: string; symbol: string; kind: AlertKind; value: string; note: string; repeat: boolean; cooldown_sec: number; expires_at: Date | null; channels: string[];
  last_price: string | null; last_fired_at: Date | null; params: Record<string, unknown>; state: Record<string, unknown>; portfolio_id: string | null };
type Fired = { userId: number; alertId: number; price: number; channels: string[]; msg: string; short: string };
const PCT_DETAIL: AlertKind[] = ["pnl_above", "pnl_below", "holding_loss", "overweight", "spread", "funding"];

async function evaluate(a: Row, s: Snapshot | undefined, series: (sym: string, tf: string) => Promise<Candle[]>, letters: Map<string, Promise<Awaited<ReturnType<typeof codal>>>>, st: Record<string, unknown>, now: number) {
  const v = Number(a.value); const p = a.params ?? {}; const lastPrice = a.last_price == null ? null : Number(a.last_price);
  let res: Result = { fire: false }; let detail = ""; let secret = "";
  switch (a.kind) {
    case "indicator": { const cs = await series(a.symbol, String(p.tf ?? "1D")); res = indicatorCheck(cs, p as unknown as IndicatorParams, v); if (res.bar && res.bar === st.bar) res.fire = false;
      detail = `${String(p.ind).toUpperCase()} = ${fmt(res.now ?? NaN)}`; break; }
    case "line": { if (!s) break; res = lineCross(p.a as { t: number; p: number }, p.b as { t: number; p: number }, lastPrice, s.price, now); detail = `خط در ${fmt(res.now ?? 0)}، قیمت ${fmt(s.price)}`; break; }
    case "pattern": { const cs = await series(a.symbol, String(p.tf ?? "1D")); res = patternCheck(cs, p.kinds as string[] | undefined); if (res.bar === st.bar) res.fire = false; detail = res.text ?? ""; break; }
    case "volume_spike": { const cs = await series(a.symbol, "1D"); res = volumeSpike(cs, v); if (res.bar === st.bar) res.fire = false; detail = `حجم ${fmt(res.now ?? 0)} برابر میانگین`; break; }
    case "script": {
      const doc = await getScript(Number(a.user_id), String(p.scriptId)); if (!doc) break;
      const cs = await series(a.symbol, String(p.tf ?? "1D")); if (cs.length < 2) break;
      const out = run(compile(doc.code), cs, { maxSteps: 2_000_000 }); const last = out.alerts.filter((x) => x.bar === cs.length - 1).pop();
      res = { fire: !!last && cs[cs.length - 1].t !== st.bar, bar: cs[cs.length - 1].t }; detail = last?.msg || doc.name; break;
    }
    case "codal": {
      const fa = findInstrument(a.symbol)?.nameFa.split("—")[0].trim(); if (!fa) break;
      if (!letters.has(fa)) letters.set(fa, codal(fa).catch(() => []));
      const list = (await letters.get(fa)!).filter((l) => !p.keyword || l.title.includes(String(p.keyword)));
      const max = Math.max(0, ...list.map((l) => l.tracingNo)); const seen = Number(st.last ?? 0);
      if (!st.last) { st.last = max || 1; break; } // first run: remember, do not flood with old letters
      const fresh = list.filter((l) => l.tracingNo > seen);
      if (fresh.length) { res = { fire: true }; st.last = max; detail = fresh.map((l) => l.title).slice(0, 3).join(" | "); }
      break;
    }
    case "option_expiry": {
      if (st.done) break; const code = tseCode(a.symbol); const o = (await options().catch(() => ({ rows: [] }))).rows.find((r) => r.insCode === code);
      if (o && o.days <= v) { res = { fire: true }; st.done = true; detail = `${fmt(o.days)} روز تا سررسید (${o.expiry})`; } break;
    }
    case "pnl_above": case "pnl_below": case "holding_loss": case "overweight": {
      if (!a.portfolio_id) break;
      const pos = [...positions(await getTxs(a.portfolio_id)).values()].map((x) => ({ symbol: x.symbol, qty: x.qty, cost: x.cost }));
      const q = await snapshots(pos.map((x) => x.symbol)); const m = portfolioMetrics(pos, (sym) => q.get(sym)?.price);
      if (a.kind === "pnl_above") { res.fire = m.pnlPct >= v; detail = `بازده کل ${fmt(m.pnlPct)}٪`; secret = `ارزش ${fmt(m.value)}`; }
      if (a.kind === "pnl_below") { res.fire = m.pnlPct <= -Math.abs(v); detail = `بازده کل ${fmt(m.pnlPct)}٪`; secret = `ارزش ${fmt(m.value)}`; }
      if (a.kind === "holding_loss") { const w = m.rows.filter((r) => r.lossPct >= v).sort((x, y) => y.lossPct - x.lossPct)[0]; res.fire = !!w; if (w) detail = `${findInstrument(w.symbol)?.nameFa ?? w.symbol}: زیان ${fmt(w.lossPct)}٪`; }
      if (a.kind === "overweight") { const w = m.rows.filter((r) => r.weightPct >= v).sort((x, y) => y.weightPct - x.weightPct)[0]; res.fire = !!w; if (w) detail = `${findInstrument(w.symbol)?.nameFa ?? w.symbol}: وزن ${fmt(w.weightPct)}٪`; }
      break;
    }
    case "screener": {
      const d = (await db.query("SELECT name, definition FROM saved_screeners WHERE id=$1 AND user_id=$2", [p.screenerId, a.user_id])).rows[0]; if (!d) break;
      const now = (await runScreener(prepare(d.definition))).slice(0, 500); const names = new Map(now.map((r) => [r.symbol, r.nameFa.split(" — ")[0]]));
      const cur = now.map((r) => r.symbol); const prev = st.members as string[] | undefined; st.members = cur;
      if (!prev) break; // first run: remember the current result
      const was = new Set(prev), is = new Set(cur); const inn = cur.filter((x) => !was.has(x)), out = prev.filter((x) => !is.has(x));
      if (!inn.length && !out.length) break;
      const nm = (x: string) => names.get(x) ?? findInstrument(x)?.nameFa.split(" — ")[0] ?? x;
      res = { fire: true }; detail = `«${d.name}» ${inn.length ? `ورود: ${inn.slice(0, 8).map(nm).join("، ")}${inn.length > 8 ? ` و ${inn.length - 8} نماد دیگر` : ""}` : ""}${inn.length && out.length ? " · " : ""}${out.length ? `خروج: ${out.slice(0, 8).map(nm).join("، ")}${out.length > 8 ? ` و ${out.length - 8} نماد دیگر` : ""}` : ""}`;
      break;
    }
    case "spread": {
      const srcs = findInstrument(a.symbol)?.sources ?? []; const pa = String(p.a ?? srcs[0]?.provider), pb = String(p.b ?? srcs[1]?.provider);
      const ta = srcs.find((x) => x.provider === pa)?.ticker, tb = srcs.find((x) => x.provider === pb)?.ticker; if (!ta || !tb || !s) break;
      const [x, y] = await Promise.all([providerLast(pa, ta), providerLast(pb, tb)]); s.spreadPct = ((x - y) / y) * 100;
      res.fire = shouldFire(rowOf(a, lastPrice), s, now); detail = `${pa} ${fmt(x)} / ${pb} ${fmt(y)} (${fmt(s.spreadPct)}٪)`; break;
    }
    case "funding": {
      const tk = findInstrument(a.symbol)?.sources.find((x) => x.provider === "binance")?.ticker; if (!tk || !s) break;
      const j = await fetch(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${tk}`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => null);
      if (j?.lastFundingRate == null) break; s.fundingPct = Number(j.lastFundingRate) * 100; res.fire = shouldFire(rowOf(a, lastPrice), s, now); detail = `فاندینگ ${fmt(s.fundingPct)}٪`; break;
    }
    default: if (s) res.fire = shouldFire(rowOf(a, lastPrice), s, now);
  }
  return { res, detail, secret };
}

let publishedAt = 0;
/** Scheduled articles: published once a minute when their time has come (lib/learn/publish.ts). */
async function publishArticles() {
  if (Date.now() - publishedAt < 60_000) return; publishedAt = Date.now();
  await publishDue().then((x) => (x.published.length || x.held.length) && console.log(new Date().toISOString(), "articles", x)).catch((e) => console.warn("articles", e.message));
}
const deliveries = createDispatcher(); const webhooks = createBackoff();
// bot and feed polling wait on other people's servers, so they run beside the evaluation, one of each at a time
const asides = new Map<string, Promise<unknown>>();
function aside(name: string, job: () => Promise<unknown>) {
  if (!asides.has(name)) asides.set(name, job().catch((e) => console.warn(name, (e as Error).message)).finally(() => asides.delete(name)));
}
async function tick() {
  await syncInstruments();
  await publishArticles();
  aside("bots", pollBots);
  aside("news", () => pollNews().then((n) => n && console.log(new Date().toISOString(), "news +", n)));
  const c = await db.connect(); const fired: Fired[] = [];
  try {
    await c.query("BEGIN");
    const all = (await c.query("SELECT * FROM alerts WHERE active AND NOT paused FOR UPDATE SKIP LOCKED")).rows as Row[];
    // a subscription may have ended since the alert was set up
    const plans = await userPlans([...new Set(all.map((a) => Number(a.user_id)))]); const over = alertsOverPlan(all, plans);
    // forget the last price of a skipped alert, so that it does not "cross" on stale data when the plan is renewed
    if (over.size) await c.query("UPDATE alerts SET last_price=NULL WHERE id = ANY($1::bigint[]) AND last_price IS NOT NULL", [[...over]]);
    const rows = all.filter((a) => !over.has(Number(a.id)));
    const snaps = await snapshots([...new Set(rows.filter((a) => !a.portfolio_id && a.kind !== "screener").map((a) => a.symbol))]);
    const cache = new Map<string, Promise<Candle[]>>();
    const series = (sym: string, tf: string) => { const k = `${sym}:${tf}`; if (!cache.has(k)) cache.set(k, getSeries(sym, (TFS.includes(tf) ? tf : "1D") as Timeframe, 300).then((r) => r.candles).catch(() => [])); return cache.get(k)!; };
    const letters = new Map<string, Promise<Awaited<ReturnType<typeof codal>>>>();
    const now = Date.now() / 1000;
    for (const a of rows) {
      if (a.expires_at && now > a.expires_at.getTime() / 1000) { await c.query("UPDATE alerts SET active=false WHERE id=$1", [a.id]); continue; }
      const s = snaps.get(a.symbol); const st = { ...(a.state ?? {}) }; const v = Number(a.value);
      let out = { res: { fire: false } as Result, detail: "", secret: "" };
      try { out = await evaluate(a, s, series, letters, st, now); } catch (e) { console.warn("alert", a.id, (e as Error).message); }
      const cooling = a.last_fired_at && now - a.last_fired_at.getTime() / 1000 < a.cooldown_sec;
      const fire = out.res.fire && !cooling; if (fire && out.res.bar) st.bar = out.res.bar;
      await c.query("UPDATE alerts SET last_price=COALESCE($2,last_price), state=$4, last_fired_at=CASE WHEN $3 THEN now() ELSE last_fired_at END, active=CASE WHEN $3 AND NOT repeat THEN false ELSE active END WHERE id=$1",
        [a.id, s?.price ?? null, fire, JSON.stringify(st)]);
      if (!fire) continue;
      const name = a.portfolio_id ? "پرتفوی" : a.kind === "screener" ? "فیلتر بازار" : findInstrument(a.symbol)?.nameFa ?? a.symbol;
      const vars = { symbol: a.symbol, name, price: s ? fmt(s.price) : "", value: fmt(v), change: s ? `${fmt(s.changePct)}٪` : "", detail: out.detail,
        time: new Date().toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" }) };
      const msg = a.note.includes("{") ? render(a.note, vars) : `${name}: ${describe(a, s, v, out.detail)}${a.note ? ` · ${a.note}` : ""}`;
      fired.push({ userId: Number(a.user_id), alertId: Number(a.id), price: s?.price ?? 0, channels: a.channels.filter((ch) => channelAllowed(ch, plans.get(Number(a.user_id))!)), msg: out.secret ? `${msg} · ${out.secret}` : msg, short: msg });
    }
    for (const f of fired) await c.query("INSERT INTO alert_events(user_id,alert_id,message,price) VALUES($1,$2,$3,$4)", [f.userId, f.alertId, f.msg, f.price]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  // deliver after commit: a failed send never rolls back the event
  for (const f of fired) {
    if (f.channels.includes("webhook")) deliveries.push(`webhook:${f.userId}`, async () => {
      if (webhooks.paused(f.userId)) return;
      const status = await deliver(f.userId, "alert", { alertId: f.alertId, message: f.msg, price: f.price });
      webhooks.record(f.userId, !/^(error|blocked)/.test(status));
    });
    deliveries.push(`notify:${f.userId}`, async () => {
      if (f.channels.includes("push")) await pushToUser(f.userId, { title: "هشدار نماگر", body: f.short, url: "/alerts" }).catch(() => 0);
      await deliverExternal(f.userId, f.alertId, f.channels, { full: f.msg, short: f.short, title: "هشدار نماگر" });
    });
  }
  if (fired.length) console.log(new Date().toISOString(), `fired ${fired.length}`);
}
const rowOf = (a: Row, lastPrice: number | null) => ({ kind: a.kind, value: Number(a.value), repeat: a.repeat, cooldownSec: 0, expiresAt: null, lastFiredAt: null, lastPrice, params: a.params });
function describe(a: Row, s: Snapshot | undefined, v: number, detail: string) {
  const k = a.kind; const label = KIND_FA[k];
  if (detail) return `${label}${PCT_DETAIL.includes(k) ? ` ${fmt(v)}٪` : k === "volume_spike" || k === "option_expiry" ? ` ${fmt(v)}` : ""} — ${detail}`;
  const unit = k.startsWith("pct") || k.startsWith("bubble") ? "٪" : k.endsWith("flow_above") ? " میلیارد تومان" : "";
  const now = k.startsWith("bubble") ? `حباب الان ${fmt(s?.bubblePct ?? 0)}٪` : k.endsWith("flow_above") ? `ورود پول حقیقی ${fmt((s?.netIndividual ?? 0) / 1e9)} میلیارد تومان` : `قیمت ${fmt(s?.price ?? 0)}`;
  const val = k.startsWith("queue") || k.startsWith("limit") ? "" : k === "in_range" ? ` ${fmt(Math.min(v, Number(a.params.hi)))} تا ${fmt(Math.max(v, Number(a.params.hi)))}` : ` ${fmt(v)}${unit}`;
  return `${label}${val} — ${now}`;
}

const once = process.argv.includes("--once");
do {
  try { await tick(); await beat("alerts", true, null, 10); } catch (e) { console.error(new Date().toISOString(), "alerts tick", (e as Error).message); await beat("alerts", false, (e as Error).message, 10); }
  if (!once) await sleep(10_000);
} while (!once);
await Promise.all(asides.values()); await deliveries.idle();
await db.end(); process.exit(0);
