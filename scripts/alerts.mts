// Alert worker (spec §8): evaluates active alerts every 10 s and delivers.
// Run as its own process: `npm run alerts`. Single instance; uses row locks so a
// second copy would not double-fire.
import { db } from "../lib/server/db.ts";
import { beat } from "../lib/server/health.ts";
import { snapshots } from "../lib/alerts/snapshot.ts";
import { shouldFire, KIND_FA, type AlertKind } from "../lib/alerts/eval.ts";
import { pushToUser } from "../lib/server/push.ts";
import { deliver } from "../lib/server/webhook.ts";
import { findInstrument } from "../lib/market/instruments.ts";

const fmt = (n: number) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 }).format(n);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tick() {
  const syms = (await db.query("SELECT DISTINCT symbol FROM alerts WHERE active")).rows.map((r) => r.symbol as string);
  if (!syms.length) return;
  const snaps = await snapshots(syms);
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const rows = (await c.query("SELECT * FROM alerts WHERE active AND symbol = ANY($1) FOR UPDATE SKIP LOCKED", [syms])).rows;
    const now = Date.now() / 1000; const fired: { userId: number; msg: string; channels: string[]; alertId: number; price: number }[] = [];
    for (const a of rows) {
      const s = snaps.get(a.symbol); if (!s) continue;
      const row = { kind: a.kind as AlertKind, value: Number(a.value), repeat: a.repeat, cooldownSec: a.cooldown_sec,
        expiresAt: a.expires_at ? a.expires_at.getTime() / 1000 : null, lastFiredAt: a.last_fired_at ? a.last_fired_at.getTime() / 1000 : null, lastPrice: a.last_price == null ? null : Number(a.last_price) };
      if (row.expiresAt && now > row.expiresAt) { await c.query("UPDATE alerts SET active=false WHERE id=$1", [a.id]); continue; }
      const fire = shouldFire(row, s, now);
      await c.query("UPDATE alerts SET last_price=$2, last_fired_at=CASE WHEN $3 THEN now() ELSE last_fired_at END, active=CASE WHEN $3 AND NOT repeat THEN false ELSE active END WHERE id=$1", [a.id, s.price, fire]);
      if (fire) {
        const name = findInstrument(a.symbol)?.nameFa ?? a.symbol;
        const unit = a.kind.startsWith("pct") || a.kind.startsWith("bubble") ? "٪" : a.kind.endsWith("flow_above") ? " میلیارد تومان" : "";
        const now2 = a.kind.startsWith("bubble") ? `حباب الان ${fmt(s.bubblePct!)}٪` : a.kind.endsWith("flow_above") ? `ورود پول حقیقی ${fmt((s.netIndividual ?? 0) / 1e9)} میلیارد تومان` : `قیمت ${fmt(s.price)}`;
        const val = a.kind.startsWith("queue") ? "" : ` ${fmt(Number(a.value))}${unit}`;
        fired.push({ userId: Number(a.user_id), alertId: Number(a.id), price: s.price, channels: a.channels,
          msg: `${name}: ${KIND_FA[a.kind as AlertKind]}${val} — ${now2}${a.note ? ` · ${a.note}` : ""}` });
      }
    }
    for (const f of fired) await c.query("INSERT INTO alert_events(user_id,alert_id,message,price) VALUES($1,$2,$3,$4)", [f.userId, f.alertId, f.msg, f.price]);
    await c.query("COMMIT");
    // deliver after commit: a failed push never rolls back the event
    for (const f of fired) {
      if (f.channels.includes("push")) await pushToUser(f.userId, { title: "هشدار نماگر", body: f.msg, url: "/alerts" }).catch(() => 0);
      if (f.channels.includes("webhook")) await deliver(f.userId, "alert", { alertId: f.alertId, message: f.msg, price: f.price }).catch(() => 0);
    }
    if (fired.length) console.log(new Date().toISOString(), `fired ${fired.length}`);
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}

const once = process.argv.includes("--once");
do {
  try { await tick(); await beat("alerts", true, null, 10); } catch (e) { console.error(new Date().toISOString(), "alerts tick", (e as Error).message); await beat("alerts", false, (e as Error).message, 10); }
  if (!once) await sleep(10_000);
} while (!once);
await db.end(); process.exit(0);
