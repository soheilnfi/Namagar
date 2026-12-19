// Renders user text as React elements only (never as HTML): paragraphs, line breaks, **bold**,
// "- " lists, "## " headings and [text](url) links. Links get nofollow/ugc and open in a new tab;
// anything that is not http(s) or a site path is shown as plain text.
import { Fragment, type ReactNode } from "react";

function inline(s: string, key: string): ReactNode[] {
  const out: ReactNode[] = []; const re = /\*\*([^*]{1,200})\*\*|\[([^\]]{1,120})\]\(([^)\s]{1,400})\)/g; let last = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<b key={`${key}b${i++}`}>{m[1]}</b>);
    else {
      const href = m[3]; const ok = /^https?:\/\/[^\s]+$/i.test(href) || /^\/[^/\\]/.test(href);
      out.push(ok ? <a key={`${key}a${i++}`} href={href} rel="nofollow noopener noreferrer ugc" target={href.startsWith("/") ? undefined : "_blank"}>{m[2]}</a> : `${m[2]} (${href})`);
    }
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

type Seg = { kind: "p" | "ul" | "ol" | "h3" | "h4"; lines: string[] };
/** Split text into paragraphs, lists and (optionally) headings; consecutive lines of one kind stay together. */
function segments(text: string, headings: boolean): Seg[] {
  const out: Seg[] = [];
  for (const block of text.replace(/\r/g, "").split(/\n{2,}/)) {
    let cur: Seg | null = null;
    for (const raw of block.split("\n")) {
      const l = raw.trim(); if (!l) continue;
      const kind: Seg["kind"] = headings && /^###\s/.test(l) ? "h4" : headings && /^##\s/.test(l) ? "h3" : /^[-•*]\s+/.test(l) ? "ul" : /^\d+[.)]\s+/.test(l) ? "ol" : "p";
      const line = kind === "ul" ? l.replace(/^[-•*]\s+/, "") : kind === "ol" ? l.replace(/^\d+[.)]\s+/, "") : kind.startsWith("h") ? l.replace(/^#+\s*/, "") : l;
      if (cur && cur.kind === kind && !kind.startsWith("h")) cur.lines.push(line);
      else { cur = { kind, lines: [line] }; out.push(cur); }
    }
  }
  return out.slice(0, 600);
}

export default function RichText({ text, headings = false }: { text: string; headings?: boolean }) {
  return (
    <div className="rich">
      {segments(text, headings).map((g, i) =>
        g.kind === "ul" ? <ul key={i}>{g.lines.map((l, j) => <li key={j}>{inline(l, `${i}-${j}`)}</li>)}</ul>
        : g.kind === "ol" ? <ol key={i}>{g.lines.map((l, j) => <li key={j}>{inline(l, `${i}-${j}`)}</li>)}</ol>
        : g.kind === "h3" ? <h3 key={i}>{inline(g.lines[0], `${i}`)}</h3>
        : g.kind === "h4" ? <h4 key={i}>{inline(g.lines[0], `${i}`)}</h4>
        : <p key={i}>{g.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l, `${i}-${j}`)}</Fragment>)}</p>)}
    </div>
  );
}
