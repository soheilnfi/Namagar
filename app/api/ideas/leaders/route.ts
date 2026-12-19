import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { wilson } from "@/lib/social/outcome";

/** Analysts ranked by measured accuracy (Wilson lower bound of hit rate), not by followers. Min 5 resolved ideas. */
export async function GET() {
  const r = await db.query(`SELECT u.id,u.handle,u.display_name,u.verified,
      count(*) FILTER (WHERE i.status='target') AS hits, count(*) FILTER (WHERE i.status='stop') AS stops,
      count(*) FILTER (WHERE i.status='expired') AS expired,
      avg(CASE WHEN i.status<>'open' AND i.direction='long' THEN (i.resolved_price/i.entry-1)*100
               WHEN i.status<>'open' AND i.direction='short' THEN (i.entry/i.resolved_price-1)*100 END)::float8 AS avg_ret
    FROM ideas i JOIN users u ON u.id=i.user_id
    WHERE u.banned_at IS NULL AND u.handle IS NOT NULL AND i.direction<>'neutral' AND i.created_at > now() - interval '365 days'
    GROUP BY u.id HAVING count(*) FILTER (WHERE i.status IN ('target','stop')) >= 5`);
  const rows = r.rows.map((x) => { const h = Number(x.hits), s = Number(x.stops); return { id: Number(x.id), handle: x.handle, name: x.display_name, verified: x.verified, hits: h, stops: s, expired: Number(x.expired), hitRate: h / (h + s), score: wilson(h, h + s), avgReturn: x.avg_ret }; })
    .sort((a, b) => b.score - a.score).slice(0, 100);
  return NextResponse.json(rows, { headers: { "Cache-Control": "public, max-age=300" } });
}
