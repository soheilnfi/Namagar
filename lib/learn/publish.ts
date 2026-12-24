// The scheduler's one job: turn due 'scheduled' articles into 'published'. Used by the alerts worker (every minute)
// and by `npm run content -- publish`. The UPDATE repeats the condition, so two workers can never publish twice,
// and every publication is written to the append-only admin_log (admin_id NULL, ip 'scheduler').
import { db } from "../server/db";
import { dueSelection } from "./schedule";
import { parse, wordCount } from "./markdown";

export async function publishDue(now = new Date()): Promise<{ published: string[]; held: string[] }> {
  const r = await db.query("SELECT slug, status, scheduled_at, body FROM articles WHERE status = 'scheduled' AND scheduled_at <= $1 ORDER BY scheduled_at LIMIT 50", [now]);
  const { due, held } = dueSelection(r.rows.map((x) => ({ slug: x.slug as string, status: x.status as string, scheduledAt: x.scheduled_at as Date, words: wordCount(parse(x.body as string)) })), now);
  const published: string[] = [];
  for (const a of due) {
    const u = await db.query(`UPDATE articles SET status = 'published', published_at = coalesce(published_at, now()) WHERE slug = $1 AND status = 'scheduled' AND scheduled_at <= now() RETURNING published_at`, [a.slug]);
    if (!u.rowCount) continue;
    await db.query("INSERT INTO admin_log(admin_id, action, target, before, after, ip) VALUES (NULL, 'article.publish', $1, $2, $3, 'scheduler')",
      [`article:${a.slug}`, JSON.stringify({ status: "scheduled", scheduledAt: a.scheduledAt }), JSON.stringify({ status: "published", publishedAt: u.rows[0].published_at })]);
    published.push(a.slug);
  }
  return { published, held: held.map((h) => h.slug) };
}
