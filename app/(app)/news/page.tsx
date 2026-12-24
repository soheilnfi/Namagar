import Link from "next/link";
import { db } from "@/lib/server/db";
import { findInstrument } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import SymbolIcon from "@/components/SymbolIcon";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/news");
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ symbol?: string }> }) {
  await syncInstruments(); const sym = (await searchParams).symbol?.toUpperCase().slice(0, 30);
  const r = await db.query(`SELECT id,source,title,link,summary,symbols,published_at FROM news_items WHERE NOT hidden ${sym ? "AND symbols @> ARRAY[$1]::text[]" : ""} ORDER BY published_at DESC LIMIT 80`, sym ? [sym] : []).catch(() => ({ rows: [] }));
  return <div style={{ maxWidth: 860 }}>
    <h1 className="page-title">اخبار بازار{sym ? ` — ${findInstrument(sym)?.nameFa ?? sym}` : ""}</h1>
    {sym && <p><Link href="/news">همه‌ی خبرها</Link></p>}
    {r.rows.length ? r.rows.map((n) => <article key={n.id} className="sp-news big">
      <a href={n.link} target="_blank" rel="noopener nofollow"><b>{n.title}</b></a>{n.summary && <p>{n.summary}</p>}
      <span className="muted">{n.source} · {new Date(n.published_at).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" })}</span>
      {(n.symbols as string[]).length > 0 && <span className="row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap" }}>{(n.symbols as string[]).slice(0, 6).map((s) => <Link key={s} href={`/symbols/${s}`} className="chip sym-cell"><SymbolIcon symbol={s} size={16} />{findInstrument(s)?.nameFa.split(" — ")[0] ?? s}</Link>)}</span>}
    </article>) : <p className="muted">هنوز خبری دریافت نشده است. منابع خبر (RSS) از پنل مدیریت، بخش تنظیمات، تعریف می‌شوند.</p>}
  </div>;
}
