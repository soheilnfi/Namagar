// Public website (landing and company pages): its own chrome and palette, independent of the app shell.
import Link from "next/link";
import { brand } from "@/lib/brand";
import { currentUser } from "@/lib/server/auth";
import { getSetting } from "@/lib/server/settings";
import { db } from "@/lib/server/db";
import SiteChrome from "@/components/site/SiteChrome";
import { SITE_MENU, Logo } from "@/components/site/menu";
import { freeForAll } from "@/lib/billing/server";
import { applySiteMenu, freeLabel } from "@/lib/shell/nav";
import { FEATURE_PATHS, pathOff } from "@/lib/featurePaths";
import { baseMetadata } from "@/lib/server/seo";

export const generateMetadata = baseMetadata;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [free, u, site, pages, features, ov, foot] = await Promise.all([freeForAll(), currentUser(), getSetting("site"),
    db.query("SELECT slug, title FROM pages WHERE published AND in_footer ORDER BY position").then((r) => r.rows as { slug: string; title: string }[]).catch(() => []),
    getSetting("features"), getSetting("siteNav"), getSetting("footer")]);
  const name = site.name || brand.name;
  // the menu as edited in the admin panel; a page switched off by a feature flag leaves the menu and the footer too
  const off = Object.entries(features).filter(([, on]) => !on).flatMap(([k]) => FEATURE_PATHS[k] ?? []); const live = (href: string) => !pathOff(href.split(/[?#]/)[0].replace(/\/[A-Z0-9_]+$/, ""), off);
  const menu = applySiteMenu(SITE_MENU, ov).map((m) => ({ ...m, cols: m.cols.map((c) => ({ ...c, items: c.items.filter((i) => live(i.href)).map((i) => (free ? freeLabel(i) : i)) })).filter((c) => c.items.length) })).filter((m) => m.cols.length);
  const cols = foot.columns.length ? foot.columns.map((c) => ({ title: c.title, links: c.links.filter((l) => live(l.href)) })).filter((c) => c.links.length) : menu.map((m) => ({ title: m.fa, links: m.cols.flatMap((c) => c.items) }));
  const footer = <footer className="st-foot" data-tone="dark">
    <div className="st-wrap st-foot-grid">
      <div><Logo name={name} /><p className="st-muted" style={{ marginTop: 14, maxWidth: 300 }}>{site.tagline || brand.tagline}</p></div>
      {cols.map((c, k) => <div key={k}><div className="st-eyebrow">{c.title}</div>{c.links.map((i) => <Link key={i.href} href={i.href}>{i.fa}</Link>)}</div>)}
    </div>
    <div className="st-wrap st-foot-bottom">
      <div className="st-foot-links">{pages.map((p) => <Link key={p.slug} href={`/p/${p.slug}`}>{p.title}</Link>)}{foot.links.filter((l) => live(l.href)).map((l) => <Link key={l.href} href={l.href}>{l.fa}</Link>)}
        {foot.social.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer">{x.name}</a>)}</div>
      <p>{site.disclaimer}</p>{foot.note && <p>{foot.note}</p>}{brand.operator && <p>{brand.operator}</p>}
      <p>© {new Date().toLocaleDateString("fa-IR", { year: "numeric" })} {name}</p>
    </div>
  </footer>;
  return <SiteChrome free={free} name={name} user={!!u} footer={footer} menu={menu}>{children}</SiteChrome>;
}
