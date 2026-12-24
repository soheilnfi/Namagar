// Broadcast: one in-app notification (the bell, the same rows notify() writes) to a segment of users, with a recipient count before sending and a history after.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
import { limited } from "@/lib/server/http";
import { getPlans } from "@/lib/billing/catalog";
import { okLink, Segment, segmentWhere } from "@/lib/admin/subs";

const PER_HOUR = 5;
const err = (error: string, status = 400) => NextResponse.json({ error }, { status });
/** The segment as SQL, or an error when it names a plan nobody can be subscribed to. */
async function whereOf(seg: Segment, firstArg = 1) {
  const plans = await getPlans(); const paid = plans.filter((p) => p.monthlyToman).map((p) => p.id);
  if (seg.kind === "plan" && !paid.includes(seg.plan)) return null;
  return segmentWhere(seg, plans.map((p) => p.id), paid, firstArg);
}

export async function GET(req: NextRequest) {
  const s = await staff(req, "broadcast"); if (isErr(s)) return s;
  const sp = req.nextUrl.searchParams;
  if (sp.get("count")) { // dry run: how many people this segment reaches right now
    const seg = Segment.safeParse({ kind: sp.get("kind"), ...(sp.get("plan") ? { plan: sp.get("plan") } : {}), ...(sp.get("days") ? { days: Number(sp.get("days")) } : {}) });
    if (!seg.success) return err("گروه گیرندگان نامعتبر است");
    const w = await whereOf(seg.data); if (!w) return err("پلن پیدا نشد");
    return NextResponse.json({ n: (await db.query(`SELECT count(*)::int n FROM users u WHERE ${w.where}`, w.args)).rows[0].n });
  }
  const [rows, plans] = await Promise.all([
    db.query(`SELECT b.id, b.segment, b.message, b.link, b.recipients, b.created_at, a.display_name AS by
      FROM broadcasts b LEFT JOIN users a ON a.id=b.admin_id ORDER BY b.id DESC LIMIT 100`).then((r) => r.rows.map((x) => ({ ...x, id: Number(x.id) }))),
    getPlans(),
  ]);
  return NextResponse.json({ rows, plans: plans.filter((p) => p.monthlyToman).map((p) => ({ id: p.id, fa: p.fa })), perHour: PER_HOUR });
}

const Body = z.object({ segment: Segment, message: z.string().trim().min(3).max(300), link: z.string().trim().max(200).default("") });
export async function POST(req: NextRequest) {
  const s = await staff(req, "broadcast"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return err("ورودی نامعتبر: متن ۳ تا ۳۰۰ نویسه و یک گروه گیرنده لازم است");
  const d = p.data; if (d.link && !okLink(d.link)) return err("پیوند باید نشانی داخل سایت باشد و با / شروع شود");
  const c = await whereOf(d.segment); const w = await whereOf(d.segment, 5); if (!c || !w) return err("پلن پیدا نشد");
  const n = (await db.query(`SELECT count(*)::int n FROM users u WHERE ${c.where}`, c.args)).rows[0].n;
  if (!n) return err("این گروه گیرنده‌ای ندارد");
  if (limited(`broadcast:${s.id}`, PER_HOUR, 3_600_000)) return err(`در هر ساعت حداکثر ${PER_HOUR} اعلان همگانی می‌توان فرستاد`, 429);
  // one statement: the notifications and the history row are written together or not at all
  const r = (await db.query(`WITH ins AS (INSERT INTO alert_events(user_id, message, link) SELECT u.id, $1::text, $2::text FROM users u WHERE ${w.where} RETURNING 1)
    INSERT INTO broadcasts(admin_id, segment, message, link, recipients) SELECT $3::bigint, $4::jsonb, $1::text, $2::text, (SELECT count(*) FROM ins) RETURNING id, recipients`,
    [d.message, d.link || null, s.id, JSON.stringify(d.segment), ...w.args])).rows[0];
  await adminLog(s, "broadcast.send", `broadcast:${r.id}`, null, { segment: d.segment, message: d.message, link: d.link || null, recipients: r.recipients });
  return NextResponse.json({ ok: true, id: Number(r.id), recipients: r.recipients });
}
