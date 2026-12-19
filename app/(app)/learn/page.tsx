import Link from "next/link";
import { db } from "@/lib/server/db";
import { ARTICLES } from "@/lib/learn/content";
import { member, isMod } from "@/lib/server/social";
export const metadata = { title: "آموزش | نماگر" };
const LEVEL_FA = { beginner: "مقدماتی", intermediate: "متوسط", advanced: "پیشرفته" } as const;
export default async function Page() {
  const db_ = await db.query("SELECT slug,title,summary,level,tags FROM articles WHERE status='published' ORDER BY published_at DESC LIMIT 100").catch(() => ({ rows: [] }));
  const all = [...db_.rows, ...ARTICLES] as { slug: string; title: string; summary: string; level: keyof typeof LEVEL_FA; tags: string[] }[];
  const staff = isMod(await member());
  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
        <div style={{ flex: 1 }}><h1 className="page-title">آموزش</h1><p className="page-sub" style={{ marginBottom: 0 }}>مقاله‌های کوتاه درباره‌ی خواندن چارت، قواعد بازارهای ایران و ابزارهای نماگر. هدف فهمیدن بازار است، نه سیگنال.</p></div>
        <Link className="btn" href="/learn/glossary">واژه‌نامه</Link>{staff && <Link className="btn primary-b" href="/learn/write">نوشتن مقاله</Link>}
      </div>
      <div className="ideas-grid">
        {all.map((a) => (
          <Link key={a.slug} href={`/learn/${a.slug}`} className="idea-card"><div className="idea-body">
            <div className="idea-meta"><span className="chip">{LEVEL_FA[a.level] ?? a.level}</span>{a.tags.map((t) => <span key={t} className="muted">#{t}</span>)}</div>
            <h3>{a.title}</h3><p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.8 }}>{a.summary}</p>
          </div></Link>
        ))}
      </div>
      <p className="note" style={{ marginTop: 24 }}>دوره‌های آموزشی مدرس‌ها و فروش آن‌ها پس از راه‌اندازی تسویه با فروشندگان اضافه می‌شود.</p>
    </>
  );
}
