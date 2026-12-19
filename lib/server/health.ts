// Data-provider health and background-job heartbeats, persisted for the admin panel and the public status page.
// Provider stats are accumulated in memory and flushed at most every 30 s per process.
import { db } from "./db";

type Acc = { ok: number; err: number; ms: number; lastOk?: number; lastErr?: { at: number; msg: string } };
const acc = new Map<string, Acc>(); let timer: ReturnType<typeof setTimeout> | null = null;
export function recordProvider(provider: string, ok: boolean, ms: number, error?: string) {
  const a = acc.get(provider) ?? { ok: 0, err: 0, ms: 0 }; acc.set(provider, a);
  if (ok) { a.ok++; a.ms += ms; a.lastOk = Date.now(); } else { a.err++; a.lastErr = { at: Date.now(), msg: (error ?? "").slice(0, 300) }; }
  timer ??= setTimeout(flush, 30_000);
}
async function flush() {
  timer = null; const items = [...acc.entries()]; acc.clear();
  for (const [p, a] of items) await db.query(`INSERT INTO provider_health(provider,last_ok,last_error_at,last_error,ok_count,err_count,avg_ms,updated_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,now()) ON CONFLICT (provider) DO UPDATE SET
      last_ok=COALESCE(EXCLUDED.last_ok, provider_health.last_ok), last_error_at=COALESCE(EXCLUDED.last_error_at, provider_health.last_error_at),
      last_error=COALESCE(EXCLUDED.last_error, provider_health.last_error), ok_count=provider_health.ok_count+EXCLUDED.ok_count,
      err_count=provider_health.err_count+EXCLUDED.err_count, avg_ms=COALESCE(EXCLUDED.avg_ms, provider_health.avg_ms), updated_at=now()`,
    [p, a.lastOk ? new Date(a.lastOk) : null, a.lastErr ? new Date(a.lastErr.at) : null, a.lastErr?.msg ?? null, a.ok, a.err, a.ok ? Math.round(a.ms / a.ok) : null]).catch(() => {});
}
/** Called by each worker after every run. Silence for 3× expectSec marks the job as down. */
export async function beat(name: string, ok: boolean, detail: string | null, expectSec: number) {
  await db.query(`INSERT INTO job_heartbeats(name,last_run,ok,detail,expect_sec) VALUES($1,now(),$2,$3,$4)
    ON CONFLICT (name) DO UPDATE SET last_run=now(), ok=EXCLUDED.ok, detail=EXCLUDED.detail, expect_sec=EXCLUDED.expect_sec`, [name, ok, detail?.slice(0, 300) ?? null, expectSec]).catch(() => {});
}
