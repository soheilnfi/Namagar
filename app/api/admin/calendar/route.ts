// Economic calendar editor (admin, content area).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
export async function GET(req: NextRequest) {
  const s = await staff(req, "content"); if (isErr(s)) return s;
  const r = await db.query("SELECT * FROM econ_events WHERE at > now()-interval '30 days' ORDER BY at LIMIT 500");
  return NextResponse.json({ rows: r.rows.map((x) => ({ ...x, id: Number(x.id) })) });
}
const Ev = z.object({ id: z.number().int().optional(), at: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)), country: z.string().trim().min(2).max(20), title: z.string().trim().min(3).max(200),
  importance: z.number().int().min(1).max(3), actual: z.string().max(40).default(""), forecast: z.string().max(40).default(""), previous: z.string().max(40).default(""), note: z.string().max(500).default("") });
export async function POST(req: NextRequest) {
  const s = await staff(req, "content"); if (isErr(s)) return s;
  const raw = await req.json().catch(() => null);
  if (raw?.delete) { await db.query("DELETE FROM econ_events WHERE id=$1", [Number(raw.delete)]); await adminLog(s, "calendar.delete", String(raw.delete), null, {}); return NextResponse.json({ ok: true }); }
  const p = Ev.safeParse(raw); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر" }, { status: 400 });
  const d = p.data; const at = /[zZ]|[+-]\d\d:?\d\d$/.test(d.at) ? d.at : `${d.at}+03:30`; // entered in Tehran time
  if (d.id) await db.query("UPDATE econ_events SET at=$2,country=$3,title=$4,importance=$5,actual=$6,forecast=$7,previous=$8,note=$9 WHERE id=$1", [d.id, at, d.country, d.title, d.importance, d.actual, d.forecast, d.previous, d.note]);
  else await db.query("INSERT INTO econ_events(at,country,title,importance,actual,forecast,previous,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8)", [at, d.country, d.title, d.importance, d.actual, d.forecast, d.previous, d.note]);
  await adminLog(s, d.id ? "calendar.update" : "calendar.add", String(d.id ?? "new"), null, { title: d.title });
  return NextResponse.json({ ok: true });
}
