// Support queue: filter, read with internal notes, reply, note, assign, change status/priority.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog, roles } from "@/lib/server/admin";
import { notify } from "@/lib/server/social";
import { getSetting, getRaw } from "@/lib/server/settings";
import { CATEGORIES, STATUS_FA, thread } from "@/lib/server/tickets";

export async function GET(req: NextRequest) {
  const s = await staff(req, "tickets"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams; const id = Number(sp.get("id"));
  if (id) { const t = await thread(id, true); return t ? NextResponse.json(t) : NextResponse.json({ error: "پیدا نشد" }, { status: 404 }); }
  const status = sp.get("status") ?? "open"; const mine = sp.get("mine") === "1"; const q = (sp.get("q") ?? "").trim().toLowerCase().slice(0, 80);
  const args: unknown[] = []; const where: string[] = [];
  if (status !== "all") { args.push(status); where.push(`t.status=$${args.length}`); }
  if (mine) { args.push(s.id); where.push(`t.assigned_to=$${args.length}`); }
  if (q) { args.push(`%${q}%`); where.push(`(lower(t.subject) LIKE $${args.length} OR lower(u.email) LIKE $${args.length} OR t.id::text=$${args.length + 1})`); args.push(q); }
  const sla = (await getSetting("support")).slaHours;
  const rows = (await db.query(`SELECT t.id, t.subject, t.category, t.status, t.priority, t.rating, t.created_at, t.updated_at, u.email, u.display_name, a.display_name AS assignee,
    (SELECT count(*) FROM ticket_messages m WHERE m.ticket_id=t.id AND NOT m.internal)::int AS msgs,
    (SELECT plan FROM subscriptions s WHERE s.user_id=t.user_id AND s.expires_at>now()) AS plan
    FROM tickets t JOIN users u ON u.id=t.user_id LEFT JOIN users a ON a.id=t.assigned_to ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END, t.priority, t.updated_at LIMIT 200`, args)).rows;
  const staffList = (await db.query("SELECT id, display_name FROM users WHERE role = ANY($1)", [Object.entries(await roles()).filter(([, v]) => v.areas.includes("tickets")).map(([k]) => k)])).rows;
  const counts = (await db.query("SELECT status, count(*)::int n FROM tickets GROUP BY status")).rows;
  return NextResponse.json({ rows: rows.map((r) => ({ ...r, id: Number(r.id), late: r.status === "open" && Date.now() - new Date(r.updated_at).getTime() > sla * 3600_000 })), staff: staffList.map((x) => ({ id: Number(x.id), name: x.display_name })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c.n])), categories: CATEGORIES, statusFa: STATUS_FA, canned: await getRaw("cannedReplies", []) });
}
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("reply"), body: z.string().trim().min(1).max(5000), close: z.boolean().default(false) }),
  z.object({ act: z.literal("note"), body: z.string().trim().min(1).max(5000) }),
  z.object({ act: z.literal("assign"), to: z.number().int().nullable() }),
  z.object({ act: z.literal("status"), status: z.enum(["open", "answered", "closed"]) }),
  z.object({ act: z.literal("priority"), priority: z.number().int().min(1).max(3) }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "tickets"); if (isErr(s)) return s;
  const id = Number(req.nextUrl.searchParams.get("id"));
  const t = (await db.query("SELECT id, user_id, subject FROM tickets WHERE id=$1", [id])).rows[0]; if (!t) return NextResponse.json({ error: "پیدا نشد" }, { status: 404 });
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر" }, { status: 400 });
  const d = p.data;
  if (d.act === "reply" || d.act === "note") await db.query("INSERT INTO ticket_messages(ticket_id,author_id,staff,internal,body) VALUES($1,$2,true,$3,$4)", [id, s.id, d.act === "note", d.body]);
  if (d.act === "reply") {
    await db.query("UPDATE tickets SET status=$2, assigned_to=coalesce(assigned_to,$3), updated_at=now() WHERE id=$1", [id, d.close ? "closed" : "answered", s.id]);
    await notify(Number(t.user_id), `پاسخ پشتیبانی: ${t.subject}`, `/support?t=${id}`).catch(() => {});
  }
  if (d.act === "assign") await db.query("UPDATE tickets SET assigned_to=$2 WHERE id=$1", [id, d.to]);
  if (d.act === "status") await db.query("UPDATE tickets SET status=$2, updated_at=now() WHERE id=$1", [id, d.status]);
  if (d.act === "priority") await db.query("UPDATE tickets SET priority=$2 WHERE id=$1", [id, d.priority]);
  if (d.act !== "reply" && d.act !== "note") await adminLog(s, `ticket.${d.act}`, `ticket:${id}`, null, d);
  return NextResponse.json({ ok: true });
}
