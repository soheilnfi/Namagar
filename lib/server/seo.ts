// Default page metadata from the admin panel (SEO settings). Used by the app and website layouts, so the root layout
// keeps its static fallback and pages that set their own title or description still win.
import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { getSetting } from "./settings";

export async function baseMetadata(): Promise<Metadata> {
  const [seo, site] = await Promise.all([getSetting("seo"), getSetting("site")]);
  const name = site.name || brand.name; const title = seo.title.trim() || `${name} — ${site.tagline || brand.tagline}`;
  const img = /^(\/(?!\/)|https:\/\/)/.test(seo.ogImage) ? seo.ogImage : "";
  return {
    title, ...(seo.description.trim() ? { description: seo.description.trim() } : {}),
    // a nested openGraph replaces the parent's whole object, so the site fields are repeated here
    ...(img ? { openGraph: { siteName: name, locale: "fa_IR", type: "website", images: [img] }, twitter: { card: "summary_large_image", images: [img] } } : {}),
    ...(seo.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
