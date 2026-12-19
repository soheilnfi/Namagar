import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";

export async function GET(req: NextRequest) {
  const s = await staff(req, "faq"); if (isErr(s)) return s;
  return NextResponse.json({ rows: (await db.query("SELECT * FROM faqs ORDER BY category, position, id")).rows.map((r) => ({ ...r, id: Number(r.id) })) });
}
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("save"), id: z.number().int().nullable(), category: z.string().trim().min(1).max(40), q: z.string().trim().min(3).max(300), a: z.string().trim().min(1).max(5000), position: z.number().int().min(0).max(1000), published: z.boolean() }),
  z.object({ act: z.literal("delete"), id: z.number().int() }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "faq"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر" }, { status: 400 });
  const d = p.data;
  if (d.act === "delete") await db.query("DELETE FROM faqs WHERE id=$1", [d.id]);
  else if (d.id) await db.query("UPDATE faqs SET category=$2,q=$3,a=$4,position=$5,published=$6 WHERE id=$1", [d.id, d.category, d.q, d.a, d.position, d.published]);
  else await db.query("INSERT INTO faqs(category,q,a,position,published) VALUES($1,$2,$3,$4,$5)", [d.category, d.q, d.a, d.position, d.published]);
  await adminLog(s, `faq.${d.act}`, d.act === "save" && d.id == null ? "faq:new" : `faq:${d.id}`, null, d.act === "save" ? { q: d.q } : null);
  return NextResponse.json({ ok: true });
}
