// Article text → a small syntax tree. The renderer (components/learn/ArticleBody.tsx) turns the tree into React
// elements, so article text never becomes HTML (decision 38); the validator, the table of contents, the FAQ
// structured data and the plain-text exports (/llms-full.txt, .md) all read the same tree.
//
// Syntax (a Markdown subset):
//   ## … ###### headings (the page title is the only H1)      **bold**   `code`   [text](/path or https://…)
//   - item / 1. item lists      | a | b | tables (second row |---|)      > callout      ``` code block ```
//   @figure(name:variant) alt text | caption        an explanatory drawing from the figure library
export type Inline = { t: "text"; v: string } | { t: "b"; c: Inline[] } | { t: "code"; v: string } | { t: "a"; href: string; c: Inline[] };
export type Block =
  | { t: "h"; level: 2 | 3 | 4 | 5 | 6; c: Inline[]; id: string }
  | { t: "p"; c: Inline[] }
  | { t: "list"; ordered: boolean; items: Inline[][] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] }
  | { t: "quote"; c: Inline[][] }
  | { t: "code"; lang: string; v: string }
  | { t: "figure"; name: string; variant: string; alt: string; caption: string }
  | { t: "bad"; v: string }; // a line the syntax does not allow (an H1, an unknown directive): reported by the validator, shown as text

export const FAQ_HEADING = "پرسش‌های متداول";

export function parseInline(s: string): Inline[] {
  const out: Inline[] = []; const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g; let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ t: "text", v: s.slice(last, m.index) });
    if (m[1] != null) out.push({ t: "b", c: parseInline(m[1]) });
    else if (m[2] != null) out.push({ t: "code", v: m[2] });
    else out.push({ t: "a", href: m[4], c: parseInline(m[3]).filter((x) => x.t !== "a") });
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ t: "text", v: s.slice(last) });
  return out;
}
export const inlineText = (c: Inline[]): string => c.map((x) => (x.t === "text" || x.t === "code" ? x.v : inlineText(x.c))).join("");
/** Anchor id of a heading: its own words, so a shared link reads well. */
export const anchor = (text: string) => text.trim().replace(/[\s\u200c]+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "بخش";

const cells = (l: string) => l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
const FIGURE = /^@figure\(([a-z0-9-]+)(?::([a-z0-9-]+))?\)\s*([^|]*?)\s*(?:\|\s*(.*))?$/;

export function parse(text: string): Block[] {
  const lines = text.replace(/\r/g, "").split("\n"); const out: Block[] = []; const ids = new Map<string, number>(); let i = 0;
  const para: string[] = []; const flush = () => { if (para.length) { out.push({ t: "p", c: parseInline(para.join(" ")) }); para.length = 0; } };
  while (i < lines.length) {
    const raw = lines[i]; const l = raw.trim();
    if (!l) { flush(); i++; continue; }
    if (l.startsWith("```")) {
      flush(); const lang = l.slice(3).trim(); const body: string[] = []; i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) body.push(lines[i++]);
      i++; out.push({ t: "code", lang, v: body.join("\n") }); continue;
    }
    const h = /^(#{1,6})\s+(.+?)\s*#*$/.exec(l);
    if (h) {
      flush(); i++;
      if (h[1].length === 1) { out.push({ t: "bad", v: l }); continue; }
      const c = parseInline(h[2]); let id = anchor(inlineText(c)); const n = (ids.get(id) ?? 0) + 1; ids.set(id, n); if (n > 1) id = `${id}-${n}`;
      out.push({ t: "h", level: h[1].length as 2, c, id }); continue;
    }
    if (l.startsWith("@")) {
      flush(); i++; const f = FIGURE.exec(l);
      out.push(f ? { t: "figure", name: f[1], variant: f[2] ?? "", alt: f[3], caption: f[4] ?? "" } : { t: "bad", v: l }); continue;
    }
    if (l.startsWith("|") && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] ?? "")) {
      flush(); const head = cells(l).map(parseInline); i += 2; const rows: Inline[][][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]).map(parseInline));
      out.push({ t: "table", head, rows }); continue;
    }
    if (l.startsWith(">")) {
      flush(); const q: string[][] = [[]];
      while (i < lines.length && lines[i].trim().startsWith(">")) { const x = lines[i++].trim().replace(/^>\s?/, ""); if (x) q[q.length - 1].push(x); else q.push([]); }
      out.push({ t: "quote", c: q.filter((p) => p.length).map((p) => parseInline(p.join(" "))) }); continue;
    }
    const li = /^([-•*]|\d+[.)])\s+(.+)$/.exec(l);
    if (li) {
      flush(); const ordered = /\d/.test(li[1]); const items: Inline[][] = [];
      while (i < lines.length) {
        const m = /^([-•*]|\d+[.)])\s+(.+)$/.exec(lines[i].trim()); if (!m || /\d/.test(m[1]) !== ordered) break;
        let item = m[2]; i++;
        // a wrapped item continues on indented lines
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^([-•*]|\d+[.)])\s+/.test(lines[i].trim())) item += " " + lines[i++].trim();
        items.push(parseInline(item));
      }
      out.push({ t: "list", ordered, items }); continue;
    }
    para.push(l); i++;
  }
  flush();
  return out;
}

export type TocItem = { id: string; text: string; level: number };
/** Table of contents: second-level headings, with the third level nested under them. */
export const toc = (blocks: Block[]): TocItem[] => blocks.flatMap((b) => (b.t === "h" && b.level <= 3 ? [{ id: b.id, text: inlineText(b.c), level: b.level }] : []));

const blockText = (b: Block): string =>
  b.t === "p" || b.t === "h" ? inlineText(b.c) : b.t === "list" ? b.items.map(inlineText).join(" ") : b.t === "quote" ? b.c.map(inlineText).join(" ")
  : b.t === "table" ? [b.head, ...b.rows].map((r) => r.map(inlineText).join(" ")).join(" ") : b.t === "figure" ? b.caption : b.t === "code" ? "" : b.v;

/** Questions and answers of the FAQ section: each third-level heading under «پرسش‌های متداول» with the text that follows it. */
export function faq(blocks: Block[]): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = []; let inFaq = false; let cur: { q: string; a: string[] } | null = null;
  const done = () => { if (cur && cur.a.length) out.push({ q: cur.q, a: cur.a.join(" ").trim() }); cur = null; };
  for (const b of blocks) {
    if (b.t === "h" && b.level === 2) { done(); inFaq = inlineText(b.c).trim() === FAQ_HEADING; continue; }
    if (!inFaq) continue;
    if (b.t === "h" && b.level === 3) { done(); cur = { q: inlineText(b.c).trim(), a: [] }; continue; }
    if (b.t === "h") continue;
    if (cur) { const x = blockText(b).trim(); if (x) cur.a.push(x); }
  }
  done();
  return out;
}
/** The opening paragraph: the direct answer shown right under the title. */
export const lead = (blocks: Block[]) => (blocks[0]?.t === "p" ? inlineText(blocks[0].c) : "");
export const plainText = (blocks: Block[]) => blocks.map(blockText).filter(Boolean).join("\n");
/** Words of readable text (a half-space joins one word). */
export const wordCount = (blocks: Block[]) => plainText(blocks).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
export function links(blocks: Block[]): string[] {
  const out: string[] = []; const walk = (c: Inline[]) => c.forEach((x) => { if (x.t === "a") out.push(x.href); if (x.t === "b" || x.t === "a") walk(x.c); });
  for (const b of blocks) {
    if (b.t === "p" || b.t === "h") walk(b.c); else if (b.t === "list") b.items.forEach(walk); else if (b.t === "quote") b.c.forEach(walk);
    else if (b.t === "table") [b.head, ...b.rows].forEach((r) => r.forEach(walk));
  }
  return out;
}
