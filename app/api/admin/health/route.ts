// Data health: provider success rates, job heartbeats, candle freshness, database and process stats.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { staff, isErr } from "@/lib/server/admin";
import { serviceStatus } from "@/lib/server/status";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { health } from "@/lib/market/registry";

export async function GET(req: NextRequest) {
  const s = await staff(req, "health"); if (isErr(s)) return s;
  const [st, fresh, dbs, tables, queue] = await Promise.all([
    serviceStatus(),
    db.query("SELECT symbol, tf, extract(epoch FROM max(t))::bigint AS last, count(*)::int n, max(source) AS source FROM candles GROUP BY symbol, tf ORDER BY symbol, tf").then((r) => r.rows).catch(() => []),
    db.query("SELECT pg_database_size(current_database())::bigint AS size, (SELECT count(*) FROM pg_stat_activity WHERE datname=current_database())::int AS conns").then((r) => r.rows[0]),
    db.query("SELECT relname AS name, n_live_tup::bigint AS rows, pg_total_relation_size(relid)::bigint AS size FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 12").then((r) => r.rows),
    db.query("SELECT status, count(*)::int n FROM backtest_jobs GROUP BY status").then((r) => r.rows).catch(() => []),
  ]);
  const now = Date.now() / 1000;
  const symbols = INSTRUMENTS.map((i) => {
    const rows = fresh.filter((f) => f.symbol === i.symbol); const d = rows.find((r) => r.tf === "1D");
    const age = d ? now - Number(d.last) : null; const limit = i.tradingHours === "tse" ? 4 * 86400 : 2 * 86400; // weekends and holidays for TSE
    return { symbol: i.symbol, nameFa: i.nameFa, market: i.market, sources: i.sources.map((x) => x.provider), stored: rows.map((r) => ({ tf: r.tf, n: r.n, last: Number(r.last), source: r.source })), stale: age == null ? null : age > limit, ageSec: age };
  });
  const mem = process.memoryUsage();
  return NextResponse.json({ ...st, live: health, symbols, db: { size: Number(dbs.size), conns: dbs.conns, tables: tables.map((t) => ({ ...t, rows: Number(t.rows), size: Number(t.size) })) },
    process: { uptime: Math.round(process.uptime()), rssMb: Math.round(mem.rss / 1e6), heapMb: Math.round(mem.heapUsed / 1e6), node: process.version }, backtestQueue: queue });
}
