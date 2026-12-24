// Content files: one Markdown file per article with a small front-matter block, and the topic map they belong to.
// Pure parsing, shared by the loader (scripts/content.mts) and the tests.
import type { Draft } from "./validate";

export type Topic = { id: number; cluster: string; pillar: boolean; keyword: string; keywords: string[]; intent: string; title: string; slug: string; tags: string[]; link: string; demand: number; evidence: string };
export type ContentFile = { meta: Record<string, string>; body: string };

/** "--- key: value … ---" then the text. Values are single lines; nothing is evaluated. */
export function parseFile(text: string): ContentFile {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text.replace(/\r/g, "").replace(/^\ufeff/, "")); if (!m) return { meta: {}, body: text.trim() };
  const meta: Record<string, string> = {};
  for (const l of m[1].split("\n")) { const i = l.indexOf(":"); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^"(.*)"$/, "$1"); }
  return { meta, body: m[2].trim() };
}
/** The article a file describes: search fields from the file, subject fields from its topic. */
export function toDraft(t: Topic, f: ContentFile): Draft & { level: string; keywords: string[]; productLink: string } {
  const level = ["beginner", "intermediate", "advanced"].includes(f.meta.level) ? f.meta.level : "beginner";
  return { slug: t.slug, title: f.meta.title || t.title, metaTitle: f.meta.meta_title ?? "", metaDescription: f.meta.meta_description ?? "", summary: f.meta.summary ?? "", keyword: t.keyword, keywords: t.keywords,
    category: t.cluster, tags: t.tags, coverAlt: f.meta.cover_alt ?? "", pillar: t.pillar, body: f.body, level, productLink: t.link };
}
