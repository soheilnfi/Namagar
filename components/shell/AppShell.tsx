import Link from "next/link";
import { currentUser } from "@/lib/server/auth";
import ShellClient, { type NavGroup } from "./ShellClient";
import { brand } from "@/lib/brand";
import { db } from "@/lib/server/db";
import { activeBanners, getSetting } from "@/lib/server/settings";
import { FEATURE_PATHS, pathOff } from "@/lib/featurePaths";
import { staffMember } from "@/lib/server/admin";
import { needsProof } from "@/lib/server/proof";
import { freeForAll, userPlan } from "@/lib/billing/server";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import Banners from "./Banners";
import Rail from "./Rail";
import { NAV, applyNav, freeLabel } from "@/lib/shell/nav";

export { NAV };
/** The app menu as the visitor should see it: defaults, then the admin's changes, then white-label and feature flags
 *  (a page that is switched off stays out whatever the menu settings say). */
export async function resolvedNav(): Promise<NavGroup[]> {
  const [features, ov, free] = await Promise.all([getSetting("features"), getSetting("nav"), freeForAll()]);
  const off = Object.entries(features).filter(([, on]) => !on).flatMap(([k]) => FEATURE_PATHS[k] ?? []);
  return applyNav(NAV, ov).map((g) => ({ ...g, items: g.items.filter((i) => !brand.hidden.some((h) => i.href === h || i.href.startsWith(h + "/")) && !pathOff(i.href.split("?")[0].replace(/\/[A-Z0-9_]+$/, ""), off)).map((i) => (free ? freeLabel(i) : i)) })).filter((g) => g.items.length);
}

export default async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  await syncInstruments();
  const [unproven, free, features, maint, banners, pages, isStaff, plan, site, nav, foot] = await Promise.all([
    user ? needsProof(user.id).catch(() => false) : false, freeForAll(), getSetting("features"), getSetting("maintenance"), activeBanners(),
    db.query("SELECT slug, title FROM pages WHERE published AND in_footer ORDER BY position, slug").then((r) => r.rows as { slug: string; title: string }[]).catch(() => []),
    user ? staffMember().then((x) => !!x) : false, user ? userPlan(user.id) : null, getSetting("site"), resolvedNav(), getSetting("footer"),
  ]);
  const off = Object.entries(features).filter(([, on]) => !on).flatMap(([k]) => FEATURE_PATHS[k] ?? []);
  const paid = !!plan && !!plan.expiresAt; const name = site.name || brand.name;
  const shown = banners.filter((b) => b.audience === "all" || (b.audience === "guests" && !user) || (b.audience === "users" && !!user) || (b.audience === "free" && !!user && !paid) || (b.audience === "paid" && paid));
  return (
    <div className="shell">
      <header className="shell-top">
        <Link href="/market" className="brand" style={{ color: "var(--text)" }}>{brand.logo ? <img src={brand.logo} alt="" width={26} height={26} /> : <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="8" fill="var(--accent)" /><path d="M7 22l6-7 4 4 8-9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>}{name}</Link>
        <ShellClient free={free} nav={nav} user={user ? { displayName: user.displayName, staff: isStaff } : null} />
      </header>
      <Banners items={[...(maint.enabled ? [{ id: "maintenance", text: maint.message, kind: "warn" as const, dismissible: false }] : []),
        ...(unproven ? [{ id: `verify-${user!.id}`, text: "ایمیلتان هنوز تأیید نشده است؛ برای استفاده از دستیار، کلید API و پیامک تأییدش کنید.", link: "/verify", kind: "info" as const, dismissible: true }] : []), ...shown]} />
      <main className="shell-main">{children}</main>
      <Rail nav={nav} user={!!user} />
      <footer className="shell-foot">
        <nav className="foot-links">{pages.map((p) => <Link key={p.slug} href={`/p/${p.slug}`}>{p.title}</Link>)}{foot.links.filter((l) => !pathOff(l.href, off)).map((l) => <Link key={l.href} href={l.href}>{l.fa}</Link>)}
          {foot.social.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer">{x.name}</a>)}</nav>
        {site.disclaimer || `${name} ابزار تحلیل است و هیچ عدد یا نمودار آن توصیه‌ی خرید یا فروش نیست.`} قیمت‌های بازار آزاد برآوردی‌اند.
        {foot.note && <div>{foot.note}</div>}
        {brand.operator && <div>ارائه‌دهنده: {brand.operator}{brand.support && <> · پشتیبانی: {brand.support}</>}</div>}
        {brand.poweredBy && <div className="muted">با فناوری نماگر</div>}</footer>
    </div>
  );
}
