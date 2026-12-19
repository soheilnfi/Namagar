// Latest news (tagged with symbols by the worker). ?symbol= filters.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
export async function GET(req: NextRequest) {
  const sym = (req.nextUrl.searchParams.get("symbol") ?? "").toUpperCase().slice(0, 30); const lim = Math.min(100, Number(req.nextUrl.searchParams.get("limit")) || 30);
  const before = Number(req.nextUrl.searchParams.get("before")) || null;
  const p: unknown[] = []; const w = ["NOT hidden"];
  if (sym) { p.push(sym); w.push(`symbols @> ARRAY[$${p.length}]::text[]`); }
  if (before) { p.push(before); w.push(`id < $${p.length}`); }
  p.push(lim);
  const r = await db.query(`SELECT id,source,title,link,summary,symbols,published_at FROM news_items WHERE ${w.join(" AND ")} ORDER BY published_at DESC, id DESC LIMIT $${p.length}`, p);
  return NextResponse.json({ items: r.rows.map((x) => ({ ...x, id: Number(x.id) })) }, { headers: { "Cache-Control": "public, max-age=60" } });
}
