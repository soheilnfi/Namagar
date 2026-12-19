// User side of support: FAQ, own tickets, new ticket, reply, close, rate.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, limited, sameOrigin } from "@/lib/server/http";
import { getSetting } from "@/lib/server/settings";
import { CATEGORIES, STATUS_FA, thread } from "@/lib/server/tickets";

export async function GET(req: NextRequest) {
  const u = await currentUser(); const id = Number(req.nextUrl.searchParams.get("id"));
  if (id) {
    if (!u) return bad("unauthorized", 401);
    const t = await thread(id, false); if (!t || t.ticket.user_id !== u.id) return bad("پیدا نشد", 404);
    const { email: _e, assignee: _a, assigned_to: _x, ...ticket } = t.ticket; return NextResponse.json({ ...t, ticket });
  }
  const faq = (await db.query("SELECT id, category, q, a FROM faqs WHERE published ORDER BY category, position, id")).rows.map((r) => ({ ...r, id: Number(r.id) }));
  const tickets = u ? (await db.query("SELECT id, subject, category, status, rating, created_at, updated_at FROM tickets WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 50", [u.id])).rows.map((r) => ({ ...r, id: Number(r.id) })) : [];
  const sup = await getSetting("support");
  return NextResponse.json({ faq, tickets, categories: CATEGORIES, status: STATUS_FA, contact: sup, signedIn: !!u });
}
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("new"), subject: z.string().trim().min(4).max(150), category: z.enum(Object.keys(CATEGORIES) as [string, ...string[]]), body: z.string().trim().min(10).max(5000) }),
  z.object({ act: z.literal("reply"), id: z.number().int(), body: z.string().trim().min(1).max(5000) }),
  z.object({ act: z.literal("close"), id: z.number().int() }),
  z.object({ act: z.literal("rate"), id: z.number().int(), rating: z.number().int().min(1).max(5) }),
]);
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("ابتدا وارد شوید", 401);
  if (limited(`ticket:${u.id}`, 20, 3600_000)) return bad("پیام‌های زیاد؛ کمی بعد دوباره بفرستید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر (موضوع حداقل ۴ و متن حداقل ۱۰ نویسه)");
  const d = p.data;
  if (d.act === "new") {
    const open = (await db.query("SELECT count(*)::int n FROM tickets WHERE user_id=$1 AND status<>'closed'", [u.id])).rows[0].n; if (open >= 5) return bad("۵ تیکت باز دارید؛ لطفاً در همان‌ها ادامه دهید");
    const prio = d.category === "billing" || d.category === "trade" ? 1 : 2;
    const t = (await db.query("INSERT INTO tickets(user_id,subject,category,priority) VALUES($1,$2,$3,$4) RETURNING id", [u.id, d.subject, d.category, prio])).rows[0];
    await db.query("INSERT INTO ticket_messages(ticket_id,author_id,body) VALUES($1,$2,$3)", [t.id, u.id, d.body]);
    return NextResponse.json({ id: Number(t.id) });
  }
  const t = (await db.query("SELECT status FROM tickets WHERE id=$1 AND user_id=$2", [d.id, u.id])).rows[0]; if (!t) return bad("پیدا نشد", 404);
  if (d.act === "reply") {
    await db.query("INSERT INTO ticket_messages(ticket_id,author_id,body) VALUES($1,$2,$3)", [d.id, u.id, d.body]);
    await db.query("UPDATE tickets SET status='open', updated_at=now() WHERE id=$1", [d.id]);
  }
  if (d.act === "close") await db.query("UPDATE tickets SET status='closed', updated_at=now() WHERE id=$1", [d.id]);
  if (d.act === "rate") { if (t.status !== "closed" && t.status !== "answered") return bad("بعد از پاسخ می‌توانید امتیاز بدهید"); await db.query("UPDATE tickets SET rating=$2 WHERE id=$1", [d.id, d.rating]); }
  return NextResponse.json({ ok: true });
}
