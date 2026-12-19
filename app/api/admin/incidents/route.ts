import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("open"), title: z.string().trim().min(3).max(150), body: z.string().max(2000).default(""), severity: z.enum(["minor", "major", "maintenance"]) }),
  z.object({ act: z.literal("update"), id: z.number().int(), body: z.string().max(2000) }),
  z.object({ act: z.literal("resolve"), id: z.number().int() }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "health"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر" }, { status: 400 });
  const d = p.data;
  if (d.act === "open") await db.query("INSERT INTO status_incidents(title,body,severity) VALUES($1,$2,$3)", [d.title, d.body, d.severity]);
  if (d.act === "update") await db.query("UPDATE status_incidents SET body=$2 WHERE id=$1", [d.id, d.body]);
  if (d.act === "resolve") await db.query("UPDATE status_incidents SET resolved_at=now() WHERE id=$1 AND resolved_at IS NULL", [d.id]);
  await adminLog(s, `incident.${d.act}`, d.act === "open" ? "incident:new" : `incident:${d.id}`, null, d); return NextResponse.json({ ok: true });
}
