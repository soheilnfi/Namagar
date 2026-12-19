import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { staff, isErr } from "@/lib/server/admin";
export async function GET(req: NextRequest) {
  const s = await staff(req, "log"); if (isErr(s)) return s;
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 60); const before = Number(req.nextUrl.searchParams.get("before")) || null;
  const rows = (await db.query(`SELECT l.id, l.action, l.target, l.before, l.after, l.ip, l.created_at, u.display_name AS admin FROM admin_log l LEFT JOIN users u ON u.id=l.admin_id
    WHERE ($1 = '' OR l.action LIKE $1 || '%' OR l.target LIKE '%' || $1 || '%') AND ($2::bigint IS NULL OR l.id < $2) ORDER BY l.id DESC LIMIT 100`, [q, before])).rows;
  return NextResponse.json({ rows: rows.map((r) => ({ ...r, id: Number(r.id) })) });
}
