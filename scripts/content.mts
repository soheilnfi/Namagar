// Content programme tool.
//   npm run content -- check             validate every file in content/articles against the topic map (no database)
//   npm run content -- load [--force]    upsert the topic map and the articles as scheduled drafts (two a day, see lib/learn/schedule.ts)
//   npm run content -- publish [--once]  publish what is due (the alerts worker also does this every minute)
//   npm run content -- status            counts by status and the next slots
// `load` never touches an article that is already published or was edited in the admin panel, and leaves a row whose
// file has not changed as it is (so a time set in the panel stays); --force rewrites all of them from the files and the plan.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { db } from "../lib/server/db.ts";
import { parseFile, toDraft, type Topic } from "../lib/learn/contentFile.ts";
import { parse, wordCount } from "../lib/learn/markdown.ts";
import { publishDue } from "../lib/learn/publish.ts";
import { slotAt } from "../lib/learn/schedule.ts";
import { ARTICLES } from "../lib/learn/content.ts";
import { errorsOf, validate, type Issue } from "../lib/learn/validate.ts";

const DIR = path.join(process.cwd(), "content");
const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);

export function readContent() {
  const topics = JSON.parse(readFileSync(path.join(DIR, "topics.json"), "utf8")) as Topic[];
  const dir = path.join(DIR, "articles"); const bySlug = new Map(topics.map((t) => [t.slug, t]));
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort() : [];
  const items: { file: string; topic: Topic; draft: ReturnType<typeof toDraft>; hash: string }[] = []; const orphans: string[] = [];
  for (const f of files) {
    const text = readFileSync(path.join(dir, f), "utf8"); const c = parseFile(text); const t = bySlug.get(c.meta.slug ?? "");
    if (!t) { orphans.push(f); continue; }
    items.push({ file: f, topic: t, draft: toDraft(t, c), hash: sha(text) });
  }
  return { topics, items, orphans };
}
/** Validate every written article against the whole plan. Returns issues per file. */
export function checkContent(c = readContent()) {
  const slugs = new Set([...c.topics.map((t) => t.slug), ...ARTICLES.map((a) => a.slug)]);
  const others = c.items.map((i) => i.draft); const report = new Map<string, Issue[]>();
  for (const i of c.items) report.set(i.file, validate(i.draft, { slugs, others }));
  const mapIssues: string[] = [];
  const dup = (k: "keyword" | "slug" | "title") => { const seen = new Map<string, number>(); for (const t of c.topics) { const v = t[k].replace(/[\s\u200c]+/g, " ").trim(); if (seen.has(v)) mapIssues.push(`topic ${t.id}: duplicate ${k} with topic ${seen.get(v)}`); seen.set(v, t.id); } };
  dup("keyword"); dup("slug"); dup("title");
  const twice = c.items.map((i) => i.topic.slug).filter((s, n, a) => a.indexOf(s) !== n); for (const s of twice) mapIssues.push(`two files for slug ${s}`);
  for (const o of c.orphans) mapIssues.push(`file ${o}: its slug is not in the topic map`);
  return { report, mapIssues };
}

async function load(force: boolean) {
  const c = readContent(); const { report, mapIssues } = checkContent(c);
  const bad = [...report].filter(([, is]) => errorsOf(is).length);
  if (mapIssues.length || bad.length) { for (const m of mapIssues) console.error("MAP", m); for (const [f, is] of bad) console.error(f, errorsOf(is).map((i) => i.code).join(",")); console.error(`not loaded: ${bad.length} article(s) with errors. Run: npm run content -- check`); process.exitCode = 1; return; }
  // the plan is replaced as a whole (ids are the publishing order and may be renumbered), in one transaction
  const cx = await db.connect();
  try {
    await cx.query("BEGIN"); await cx.query("DELETE FROM content_topics");
    for (const t of c.topics) await cx.query(`INSERT INTO content_topics(id, cluster, pillar, keyword, keywords, intent, title, slug, tags, link, demand, evidence, planned_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [t.id, t.cluster, t.pillar, t.keyword, t.keywords, t.intent, t.title, t.slug, t.tags, t.link, t.demand, t.evidence, slotAt(t.id - 1)]);
    await cx.query("COMMIT");
  } catch (e) { await cx.query("ROLLBACK"); throw e; } finally { cx.release(); }
  let added = 0, updated = 0, kept = 0;
  for (const i of c.items) {
    const d = i.draft; const cur = (await db.query("SELECT status, source_hash FROM articles WHERE slug = $1", [d.slug])).rows[0];
    if (cur && !force && (cur.status === "published" || cur.source_hash == null)) { kept++; continue; } // published, or edited in the panel: the panel's copy wins
    if (cur && !force && cur.source_hash === i.hash) { kept++; continue; } // unchanged file: keep the row, and any new time set in the panel
    const args = [d.slug, d.title, d.summary, d.body, d.tags, d.level, slotAt(i.topic.id - 1), d.category, d.metaTitle, d.metaDescription, d.keyword, d.keywords, d.coverAlt, d.pillar, d.productLink, i.hash];
    await db.query(`INSERT INTO articles(slug, title, summary, body, tags, level, status, scheduled_at, category, meta_title, meta_description, keyword, keywords, cover_alt, pillar, product_link, source_hash, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,'scheduled',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, now())
      ON CONFLICT (slug) DO UPDATE SET title=$2, summary=$3, body=$4, tags=$5, level=$6, status='scheduled', scheduled_at=$7, category=$8, meta_title=$9, meta_description=$10, keyword=$11, keywords=$12, cover_alt=$13, pillar=$14, product_link=$15, source_hash=$16, updated_at=now()`, args);
    if (cur) updated++; else added++;
  }
  console.log(`topics: ${c.topics.length}; articles: ${added} added, ${updated} updated, ${kept} left as they are; not yet written: ${c.topics.length - c.items.length}`);
}
function check() {
  const c = readContent(); const { report, mapIssues } = checkContent(c); let errors = mapIssues.length, warns = 0;
  for (const m of mapIssues) console.log("MAP  ", m);
  for (const [f, is] of report) {
    const d = c.items.find((i) => i.file === f)!.draft; const e = errorsOf(is); errors += e.length; warns += is.length - e.length;
    if (is.length || process.argv.includes("--all")) console.log(`${e.length ? "FAIL" : "ok  "} ${f}  (${wordCount(parse(d.body))} words)`);
    for (const i of is) if (i.level === "error" || process.argv.includes("--warn")) console.log(`     ${i.level === "error" ? "✗" : "·"} [${i.code}] ${i.msg}`);
  }
  console.log(`${c.items.length} of ${c.topics.length} written; ${errors} error(s), ${warns} warning(s)`);
  if (errors) process.exitCode = 1;
}
async function status() {
  const r = await db.query("SELECT status, count(*)::int AS n FROM articles GROUP BY 1 ORDER BY 1"); console.log(Object.fromEntries(r.rows.map((x) => [x.status, x.n])));
  const n = await db.query("SELECT slug, scheduled_at FROM articles WHERE status = 'scheduled' ORDER BY scheduled_at LIMIT 4"); for (const x of n.rows) console.log(new Date(x.scheduled_at).toISOString(), x.slug);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cmd = process.argv[2];
  if (cmd === "check") check();
  else if (cmd === "load") await load(process.argv.includes("--force"));
  else if (cmd === "status") await status();
  else if (cmd === "publish") {
    const tick = async () => { try { const x = await publishDue(); if (x.published.length || x.held.length) console.log(new Date().toISOString(), x); } catch (e) { console.error(new Date().toISOString(), "publish", (e as Error).message); } };
    await tick();
    if (!process.argv.includes("--once")) { setInterval(tick, 60_000); await new Promise(() => 0); }
  } else { console.log("usage: content check [--warn] [--all] | load [--force] | publish [--once] | status"); process.exitCode = 1; }
  await db.end();
}
