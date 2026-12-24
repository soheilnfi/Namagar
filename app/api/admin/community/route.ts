// What users publish and no other screen manages: marketplace listings, ideas, comments, saved scripts (counts only), contests.
// Reports stay in the moderation queue (/mod); hiding here writes the same mod_log entry and closes the item's open reports.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
import { modLog, notify } from "@/lib/server/social";
import { contestError, listingWhere } from "@/lib/admin/community";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const like = (q: string) => `%${q.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`;
const PAGE = 50;

export async function GET(req: NextRequest) {
  const s = await staff(req, "community"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams; const part = sp.get("part") ?? "overview";
  const q = (sp.get("q") ?? "").trim().slice(0, 80); const filter = sp.get("filter") ?? ""; const page = Math.max(0, Number(sp.get("page")) || 0);

  if (part === "listings") {
    const where = [listingWhere(filter)]; const args: unknown[] = [];
    if (q) { args.push(like(q)); where.push(`(lower(l.name) LIKE $1 OR lower(u.display_name) LIKE $1 OR lower(coalesce(u.handle,'')) LIKE $1 OR l.id::text = '${/^\d+$/.test(q) ? q : "0"}')`); }
    const from = `FROM listings l JOIN users u ON u.id=l.user_id WHERE ${where.join(" AND ")}`;
    // "sales" are access rows that are not free installs. Money is not stored per listing, so there is no revenue column.
    const [rows, total] = await Promise.all([
      db.query(`SELECT l.id,l.name,l.mode,l.price_toman::float8 AS price,l.is_strategy,l.version,l.installs,l.likes,l.hidden,l.created_at,l.updated_at,
        u.id AS uid,u.display_name AS author,u.handle,
        (SELECT count(*) FROM listing_access a WHERE a.listing_id=l.id)::int AS access,
        (SELECT count(*) FROM listing_access a WHERE a.listing_id=l.id AND a.kind<>'free')::int AS sales,
        (SELECT count(*) FROM reports r WHERE r.kind='listing' AND r.ref=l.id::text AND r.status='open')::int AS reports
        ${from} ORDER BY l.id DESC LIMIT ${PAGE} OFFSET ${page * PAGE}`, args).then((r) => r.rows),
      db.query(`SELECT count(*)::int n ${from}`, args).then((r) => r.rows[0].n),
    ]);
    return NextResponse.json({ rows: rows.map(ids), total, paidEnabled: process.env.MARKET_PAID_ENABLED === "1" });
  }

  if (part === "ideas") {
    const where = ["i.deleted_at IS NULL"]; const args: unknown[] = [];
    if (filter === "hidden") where.push("i.hidden");
    if (filter === "reported") where.push("EXISTS (SELECT 1 FROM reports r WHERE r.kind='idea' AND r.ref=i.id::text AND r.status='open')");
    if (filter === "open") where.push("i.status='open'");
    if (q) { args.push(like(q)); where.push(`(lower(i.title) LIKE $1 OR lower(i.symbol) LIKE $1 OR lower(coalesce(i.symbol_name,'')) LIKE $1 OR lower(u.display_name) LIKE $1 OR lower(coalesce(u.handle,'')) LIKE $1)`); }
    const from = `FROM ideas i JOIN users u ON u.id=i.user_id WHERE ${where.join(" AND ")}`;
    const [rows, total] = await Promise.all([
      db.query(`SELECT i.id,i.symbol,i.symbol_name,i.tf,i.direction,i.title,i.status,i.likes,i.comments,i.views,i.reshares,i.hidden,i.created_at,
        u.id AS uid,u.display_name AS author,u.handle,
        (SELECT count(*) FROM reports r WHERE r.kind='idea' AND r.ref=i.id::text AND r.status='open')::int AS reports
        ${from} ORDER BY i.id DESC LIMIT ${PAGE} OFFSET ${page * PAGE}`, args).then((r) => r.rows),
      db.query(`SELECT count(*)::int n ${from}`, args).then((r) => r.rows[0].n),
    ]);
    return NextResponse.json({ rows: rows.map(ids), total });
  }

  if (part === "comments") {
    const where = ["c.deleted_at IS NULL"]; const args: unknown[] = [];
    if (filter === "hidden") where.push("c.hidden");
    if (filter === "reported") where.push("EXISTS (SELECT 1 FROM reports r WHERE r.kind='comment' AND r.ref=c.id::text AND r.status='open')");
    if (q) { args.push(like(q)); where.push(`(lower(c.body) LIKE $1 OR lower(u.display_name) LIKE $1 OR lower(coalesce(u.handle,'')) LIKE $1)`); }
    const from = `FROM comments c JOIN users u ON u.id=c.user_id WHERE ${where.join(" AND ")}`;
    const [rows, total] = await Promise.all([
      db.query(`SELECT c.id,c.kind,c.ref,left(c.body,240) AS body,c.likes,c.hidden,c.created_at,u.id AS uid,u.display_name AS author,u.handle,
        (SELECT count(*) FROM reports r WHERE r.kind='comment' AND r.ref=c.id::text AND r.status='open')::int AS reports
        ${from} ORDER BY c.id DESC LIMIT ${PAGE} OFFSET ${page * PAGE}`, args).then((r) => r.rows),
      db.query(`SELECT count(*)::int n ${from}`, args).then((r) => r.rows[0].n),
    ]);
    return NextResponse.json({ rows: rows.map(ids), total });
  }

  // overview: tiles, contests, and who saves the most scripts (private code is encrypted: only counts are shown)
  const [counts, contests, scripters] = await Promise.all([
    db.query(`SELECT
      (SELECT count(*) FROM ideas WHERE deleted_at IS NULL)::int AS ideas, (SELECT count(*) FROM ideas WHERE deleted_at IS NULL AND created_at > now()-interval '7 days')::int AS ideas7,
      (SELECT count(*) FROM scripts)::int AS scripts, (SELECT count(*) FROM scripts WHERE created_at > now()-interval '7 days')::int AS scripts7, (SELECT count(DISTINCT user_id) FROM scripts)::int AS scripters,
      (SELECT count(*) FROM comments WHERE deleted_at IS NULL)::int AS comments, (SELECT count(*) FROM comments WHERE deleted_at IS NULL AND created_at > now()-interval '7 days')::int AS comments7,
      (SELECT count(*) FROM listings)::int AS listings, (SELECT count(*) FROM listings WHERE created_at > now()-interval '7 days')::int AS listings7, (SELECT count(*) FROM listings WHERE hidden)::int AS listings_hidden,
      (SELECT count(*) FROM reports WHERE status='open')::int AS reports, (SELECT count(*) FROM (SELECT 1 FROM reports WHERE status='open' GROUP BY kind,ref) x)::int AS reported_items,
      (SELECT count(*) FROM reports WHERE created_at > now()-interval '7 days')::int AS reports7`).then((r) => r.rows[0]),
    db.query(`SELECT c.id,c.title,c.currency,c.initial::float8 AS initial,c.starts_at,c.ends_at,(SELECT count(*) FROM paper_accounts a WHERE a.contest_id=c.id)::int AS players
      FROM contests c ORDER BY c.ends_at DESC LIMIT 200`).then((r) => r.rows),
    db.query(`SELECT u.id AS uid,u.display_name AS author,u.handle,count(*)::int AS n,max(s.updated_at) AS updated FROM scripts s JOIN users u ON u.id=s.user_id GROUP BY u.id ORDER BY n DESC, updated DESC LIMIT 15`).then((r) => r.rows),
  ]);
  return NextResponse.json({ counts, contests: contests.map(ids), scripters: scripters.map(ids) });
}
// pg returns BIGINT as text; the panel wants numbers for keys and for "open this user"
function ids<T extends Record<string, unknown>>(r: T): T { const o: Record<string, unknown> = { ...r }; for (const k of ["id", "uid"]) if (o[k] != null) o[k] = Number(o[k]); return o as T; }

const TABLE = { idea: "ideas", comment: "comments", listing: "listings" } as const;
const Contest = z.object({ title: z.string().trim().min(2).max(80), currency: z.enum(["IRT", "USDT"]), initial: z.number().positive().max(1e13), startsAt: z.string().datetime({ offset: true }), endsAt: z.string().datetime({ offset: true }) });
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("hide"), kind: z.enum(["idea", "comment", "listing"]), id: z.number().int().positive(), note: z.string().trim().max(500).default("") }),
  z.object({ act: z.literal("unhide"), kind: z.enum(["idea", "comment", "listing"]), id: z.number().int().positive(), note: z.string().trim().max(500).default("") }),
  z.object({ act: z.literal("contestSave"), id: z.number().int().positive().optional(), contest: Contest }),
  z.object({ act: z.literal("contestDelete"), id: z.number().int().positive() }),
]);

export async function POST(req: NextRequest) {
  const s = await staff(req, "community"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر: " + p.error.issues[0]?.path.join("."));
  const d = p.data;

  if (d.act === "hide" || d.act === "unhide") {
    const t = TABLE[d.kind]; const hide = d.act === "hide";
    const row = (await db.query(`SELECT user_id, hidden FROM ${t} WHERE id=$1`, [d.id])).rows[0]; if (!row) return bad("پیدا نشد", 404);
    await db.query(`UPDATE ${t} SET hidden=$2 WHERE id=$1`, [d.id, hide]);
    // same wording, same trail as the moderation queue: the owner is told, the item's open reports are closed
    if (hide && !row.hidden) await notify(Number(row.user_id), `یکی از محتواهای شما به دلیل نقض قواعد پنهان شد${d.note ? `: ${d.note}` : ""}`, "/rules");
    await db.query("UPDATE reports SET status='actioned', handled_by=$3, handled_at=now() WHERE kind=$1 AND ref=$2 AND status='open'", [d.kind, String(d.id), s.id]);
    await modLog(s.id, d.act, d.kind, d.id, d.note);
    await adminLog(s, `community.${d.act}`, `${d.kind}:${d.id}`, { hidden: row.hidden }, { hidden: hide, note: d.note });
    return NextResponse.json({ ok: true });
  }

  if (d.act === "contestSave") {
    const c = d.contest;
    const prev = d.id ? (await db.query("SELECT id,title,currency,initial::float8 AS initial,starts_at,ends_at,(SELECT count(*) FROM paper_accounts a WHERE a.contest_id=contests.id)::int AS players FROM contests WHERE id=$1", [d.id])).rows[0] : null;
    if (d.id && !prev) return bad("پیدا نشد", 404);
    const why = contestError(c, prev, prev?.players ?? 0); if (why) return bad(why, 409);
    const id = prev
      ? (await db.query("UPDATE contests SET title=$2,currency=$3,initial=$4,starts_at=$5,ends_at=$6 WHERE id=$1 RETURNING id", [d.id, c.title, c.currency, c.initial, c.startsAt, c.endsAt])).rows[0].id
      : (await db.query("INSERT INTO contests(title,currency,initial,starts_at,ends_at) VALUES($1,$2,$3,$4,$5) RETURNING id", [c.title, c.currency, c.initial, c.startsAt, c.endsAt])).rows[0].id;
    await adminLog(s, "contest.save", `contest:${id}`, prev, c);
    return NextResponse.json({ ok: true, id: Number(id) });
  }

  // deleting would turn the players' contest accounts into ordinary ones (the foreign key sets NULL): only an empty contest goes
  const players = (await db.query("SELECT count(*)::int n FROM paper_accounts WHERE contest_id=$1", [d.id])).rows[0].n;
  if (players > 0) return bad(`${players} شرکت‌کننده دارد؛ به‌جای حذف، تاریخ پایان را جلو بیاورید`, 409);
  const before = (await db.query("DELETE FROM contests WHERE id=$1 AND NOT EXISTS (SELECT 1 FROM paper_accounts WHERE contest_id=$1) RETURNING *", [d.id])).rows[0];
  if (!before) return bad("پیدا نشد", 404);
  await adminLog(s, "contest.delete", `contest:${d.id}`, before, null);
  return NextResponse.json({ ok: true });
}
