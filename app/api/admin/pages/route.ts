// Static pages (about, terms, privacy, contact, …): Markdown-lite body, published flag, footer placement.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";

export async function GET(req: NextRequest) {
  const s = await staff(req, "content"); if (isErr(s)) return s;
  return NextResponse.json({ rows: (await db.query("SELECT p.*, u.display_name AS editor FROM pages p LEFT JOIN users u ON u.id=p.updated_by ORDER BY position, slug")).rows });
}
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("save"), slug: z.string().regex(/^[a-z0-9-]{2,40}$/), title: z.string().trim().min(1).max(120), body: z.string().max(100_000), published: z.boolean(), inFooter: z.boolean(), position: z.number().int().min(0).max(1000) }),
  z.object({ act: z.literal("delete"), slug: z.string().max(40) }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "content"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر: " + p.error.issues[0]?.path.join(".") }, { status: 400 });
  const d = p.data; const before = (await db.query("SELECT title, published, in_footer FROM pages WHERE slug=$1", [d.slug])).rows[0] ?? null;
  if (d.act === "delete") await db.query("DELETE FROM pages WHERE slug=$1", [d.slug]);
  else await db.query(`INSERT INTO pages(slug,title,body,published,in_footer,position,updated_by,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,now())
    ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title, body=EXCLUDED.body, published=EXCLUDED.published, in_footer=EXCLUDED.in_footer, position=EXCLUDED.position, updated_by=EXCLUDED.updated_by, updated_at=now()`,
    [d.slug, d.title, d.body, d.published, d.inFooter, d.position, s.id]);
  await adminLog(s, `page.${d.act}`, `page:${d.slug}`, before, d.act === "save" ? { title: d.title, published: d.published, inFooter: d.inFooter } : null);
  return NextResponse.json({ ok: true });
}
