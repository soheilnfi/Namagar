// Canonical address, description and share image of a public page. The canonical is relative: the root layout's
// metadataBase (PUBLIC_URL) makes it absolute.
import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { FREE_PRICING, ogKey, PAGES, type PagePath } from "@/lib/seo/pages";
import { getSetting } from "./settings";

export async function metaFor(path: string, title: string, description: string, image: string): Promise<Metadata> {
  const [seo, site] = await Promise.all([getSetting("seo"), getSetting("site")]);
  const siteName = site.name || brand.name;
  const images = [/^(\/(?!\/)|https:\/\/)/.test(seo.ogImage) ? seo.ogImage : image]; // one image set in the panel wins everywhere
  return {
    title, description, alternates: { canonical: path },
    openGraph: { siteName, locale: "fa_IR", type: "website", url: path, title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
/** Metadata of a page listed in lib/seo/pages. The home page keeps the title and description set in the panel. */
export async function pageMeta(path: PagePath): Promise<Metadata> {
  const p = path === "/pricing" && (await getSetting("billing")).freeForAll ? FREE_PRICING : PAGES[path]; const image = `/og/${ogKey(path)}.png`;
  if (path !== "/") return metaFor(path, `${p.title} | ${brand.name}`, p.description, image);
  const [seo, site] = await Promise.all([getSetting("seo"), getSetting("site")]);
  return metaFor("/", seo.title.trim() || `${site.name || brand.name} — ${site.tagline || brand.tagline}`, seo.description.trim() || p.description, image);
}
