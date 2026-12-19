// Public website (landing and company pages): its own chrome and palette, independent of the app shell.
import Link from "next/link";
import { brand } from "@/lib/brand";
import { currentUser } from "@/lib/server/auth";
import { getSetting } from "@/lib/server/settings";
import { db } from "@/lib/server/db";
import SiteChrome from "@/components/site/SiteChrome";
import { SITE_MENU, Logo } from "@/components/site/menu";

import { getLang } from "@/lib/i18n/server";
import { tr } from "@/lib/i18n";
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [u, site, pages] = await Promise.all([currentUser(), getSetting("site"),
    db.query("SELECT slug, title FROM pages WHERE published AND in_footer ORDER BY position").then((r) => r.rows as { slug: string; title: string }[]).catch(() => [])]);
  const name = site.name || brand.name; const lang = await getLang(); const t = (x: string) => tr(lang, x);
  const footer = <footer className="st-foot" data-tone="dark">
    <div className="st-wrap st-foot-grid">
      <div><Logo name={name} /><p className="st-muted" style={{ marginTop: 14, maxWidth: 300 }}>{site.tagline || brand.tagline}</p></div>
      {SITE_MENU.map((m) => <div key={m.fa}><div className="st-eyebrow">{t(m.fa)}</div>{m.cols.flatMap((c) => c.items).map((i) => <Link key={i.href} href={i.href}>{t(i.fa)}</Link>)}</div>)}
    </div>
    <div className="st-wrap st-foot-bottom">
      <div className="st-foot-links">{pages.map((p) => <Link key={p.slug} href={`/p/${p.slug}`}>{p.title}</Link>)}<Link href="/rules">{t("قوانین")}</Link><Link href="/status">{t("وضعیت سرویس")}</Link><Link href="/support">{t("پشتیبانی")}</Link></div>
      <p>{site.disclaimer}</p>{brand.operator && <p>{brand.operator}</p>}
      <p>© {new Date().toLocaleDateString(lang === "en" ? "en-GB" : "fa-IR", { year: "numeric" })} {name}</p>
    </div>
  </footer>;
  return <SiteChrome name={name} user={!!u} footer={footer}>{children}</SiteChrome>;
}
