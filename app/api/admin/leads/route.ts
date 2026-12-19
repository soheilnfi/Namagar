import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
export async function GET(req: NextRequest) {
  const s = await staff(req, "tickets"); if (isErr(s)) return s;
  const st = req.nextUrl.searchParams.get("status") ?? "new";
  const r = await db.query(`SELECT id,kind,name,company,contact,message,status,note,created_at FROM leads ${st === "all" ? "" : "WHERE status=$1"} ORDER BY created_at DESC LIMIT 300`, st === "all" ? [] : [st]);
  const counts = Object.fromEntries((await db.query("SELECT status, count(*)::int n FROM leads GROUP BY status")).rows.map((x) => [x.status, x.n]));
  return NextResponse.json({ rows: r.rows.map((x) => ({ ...x, id: Number(x.id) })), counts });
}
const Patch = z.object({ id: z.number().int(), status: z.enum(["new", "contacted", "closed"]).optional(), note: z.string().max(1000).optional() });
export async function PATCH(req: NextRequest) {
  const s = await staff(req, "tickets"); if (isErr(s)) return s;
  const p = Patch.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر" }, { status: 400 });
  await db.query("UPDATE leads SET status=coalesce($2,status), note=coalesce($3,note) WHERE id=$1", [p.data.id, p.data.status ?? null, p.data.note ?? null]);
  await adminLog(s, "lead.update", String(p.data.id), null, p.data);
  return NextResponse.json({ ok: true });
}
