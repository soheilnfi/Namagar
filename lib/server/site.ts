// The public origin of the site, for canonical links, sitemap, feeds and structured data. PUBLIC_URL in production;
// without it the request's own host is used so development and previews still produce working absolute links.
import { headers } from "next/headers";
export async function siteUrl(): Promise<string> {
  const env = (process.env.PUBLIC_URL || "").replace(/\/+$/, ""); if (env) return env;
  const h = await headers(); const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3300";
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  return `${h.get("x-forwarded-proto")?.split(",")[0] ?? (local ? "http" : "https")}://${host}`;
}
