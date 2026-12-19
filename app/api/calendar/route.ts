// Economic calendar (events entered from the admin panel). ?days= (default 14) from yesterday.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
export async function GET(req: NextRequest) {
  const days = Math.min(120, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 14));
  const imp = Math.min(3, Math.max(1, Number(req.nextUrl.searchParams.get("importance")) || 1));
  const r = await db.query("SELECT id,at,country,title,importance,actual,forecast,previous,note FROM econ_events WHERE at > now()-interval '1 day' AND at < now()+make_interval(days => $1) AND importance >= $2 ORDER BY at LIMIT 300", [days, imp]);
  return NextResponse.json({ items: r.rows.map((x) => ({ ...x, id: Number(x.id) })) }, { headers: { "Cache-Control": "public, max-age=60" } });
}
