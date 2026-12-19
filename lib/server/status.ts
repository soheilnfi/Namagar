// Service status computed from provider health and job heartbeats (admin panel and public /status page).
import { db } from "./db";
export const PROVIDER_FA: Record<string, string> = { binance: "قیمت جهانی رمزارز (بایننس)", nobitex: "قیمت تومانی رمزارز (نوبیتکس)", wallex: "قیمت تومانی رمزارز (والکس)", tgju: "طلا، سکه و ارز آزاد", tsetmc: "بورس تهران (TSETMC)" };
export const JOB_FA: Record<string, string> = { alerts: "ارسال هشدارها", "tse-collect": "جمع‌آوری داده‌ی بورس", "backtest-worker": "اجرای بک‌تست", "trade-sync": "همگام‌سازی سفارش‌ها", "trade-conditionals": "سفارش‌های شرطی", "trade-daily-loss": "کنترل زیان روزانه", "trade-algo": "سفارش‌های الگوریتمی" };
export type Level = "up" | "degraded" | "down" | "unknown";
export async function serviceStatus() {
  const [prov, jobs, inc] = await Promise.all([
    db.query("SELECT * FROM provider_health ORDER BY provider").then((r) => r.rows),
    db.query("SELECT name, last_run, ok, detail, expect_sec, extract(epoch FROM now()-last_run)::int AS ago FROM job_heartbeats ORDER BY name").then((r) => r.rows),
    db.query("SELECT id, title, body, severity, started_at, resolved_at FROM status_incidents WHERE resolved_at IS NULL OR resolved_at > now()-interval '30 days' ORDER BY started_at DESC LIMIT 30").then((r) => r.rows),
  ]);
  const now = Date.now();
  const providers = prov.map((p) => {
    const okAt = p.last_ok ? new Date(p.last_ok).getTime() : 0; const errAt = p.last_error_at ? new Date(p.last_error_at).getTime() : 0;
    const total = Number(p.ok_count) + Number(p.err_count); const rate = total ? Number(p.ok_count) / total : 1;
    const level: Level = !okAt ? "down" : errAt > okAt && now - okAt > 15 * 60_000 ? "down" : errAt > okAt || rate < 0.95 ? "degraded" : "up";
    return { id: p.provider, fa: PROVIDER_FA[p.provider] ?? p.provider, level, lastOk: p.last_ok, lastError: p.last_error, lastErrorAt: p.last_error_at, successRate: rate, avgMs: p.avg_ms, calls: total };
  });
  const workers = jobs.map((j) => ({ id: j.name, fa: JOB_FA[j.name] ?? j.name, level: (j.ago > j.expect_sec * 3 ? "down" : !j.ok ? "degraded" : "up") as Level, lastRun: j.last_run, ago: j.ago, detail: j.detail }));
  const openInc = inc.filter((i) => !i.resolved_at);
  const all = [...providers, ...workers];
  const overall: Level = openInc.some((i) => i.severity === "major") || all.some((x) => x.level === "down") ? "down" : openInc.length || all.some((x) => x.level === "degraded") ? "degraded" : all.length ? "up" : "unknown";
  return { overall, providers, workers, incidents: inc.map((i) => ({ ...i, id: Number(i.id) })) };
}
