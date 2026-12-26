// White-label sections (BRAND_HIDE), admin feature flags and maintenance mode.
// Flags come from /api/flags (database-backed) and are cached here for 15 s per instance.
import { NextResponse, type NextRequest } from "next/server";
import { pathOff } from "./lib/featurePaths";
const hidden = (process.env.BRAND_HIDE ?? "").split(",").map((s) => s.trim()).filter((s) => /^\/[\w-]+$/.test(s));
type Flags = { off: string[]; maintenance: { enabled: boolean; message: string; readOnly: boolean }; widgets?: { enabled: boolean; domains: string[] }; noindex?: boolean };
let flags: { at: number; v: Flags } | null = null; let loading: Promise<void> | null = null;
async function load() {
  if (flags && Date.now() - flags.at < 15_000) return;
  // the server asks itself over loopback: an address built from the request would follow its Host and X-Forwarded-Proto
  const url = `${process.env.FLAGS_ORIGIN || `http://127.0.0.1:${process.env.PORT || 3300}`}/api/flags`;
  loading ??= fetch(url, { cache: "no-store", signal: AbortSignal.timeout(2000) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`flags ${r.status}`))))
    .then((v: Flags) => { if (!Array.isArray(v?.off) || !v.maintenance) throw new Error("flags shape"); flags = { at: Date.now(), v }; })
    .catch(() => { flags = { at: Date.now() - 10_000, v: flags?.v ?? { off: [], maintenance: { enabled: false, message: "", readOnly: true } } }; }).finally(() => { loading = null; });
  await loading;
}
// Always reachable, even in maintenance: sign-in, the admin panel and its APIs, status, flags.
const ALWAYS = ["/api/flags", "/api/auth", "/api/admin", "/admin", "/login", "/forgot", "/reset", "/status", "/api/health"];
export async function middleware(req: NextRequest) {
  const p = req.nextUrl.pathname;
  if (hidden.some((h) => p === h || p.startsWith(h + "/") || p.startsWith("/api" + h))) return p.startsWith("/api") ? NextResponse.json({ error: "not available" }, { status: 404 }) : NextResponse.redirect(new URL("/", req.url));
  const quiet = () => { const res = NextResponse.next(); res.headers.set("X-Robots-Tag", "noindex, nofollow"); return res; };
  // these never wait for the flags; the staging header uses whatever was loaded last
  if (ALWAYS.some((a) => p === a || p.startsWith(a + "/"))) return flags?.v.noindex ? quiet() : undefined;
  await load(); const f = flags?.v; if (!f) return;
  if (p.startsWith("/embed/")) {
    // Widgets: framed by other sites (allow-list from the admin panel), never with the visitor's account.
    const w = f.widgets ?? { enabled: true, domains: [] };
    if (!w.enabled) return new NextResponse("widgets are off", { status: 404 });
    const anc = w.domains.length ? w.domains.flatMap((d) => [`https://${d}`, `https://*.${d}`]).join(" ") : "*";
    const h = new Headers(req.headers); h.delete("cookie");
    const res = NextResponse.next({ request: { headers: h } });
    res.headers.set("Content-Security-Policy", `frame-ancestors ${anc}`);
    return res;
  }
  if (pathOff(p, f.off)) return p.startsWith("/api") ? NextResponse.json({ error: "این بخش موقتاً غیرفعال است" }, { status: 503 }) : NextResponse.redirect(new URL("/?off=1", req.url));
  if (f.maintenance.enabled) {
    if (p.startsWith("/api")) { if (!f.maintenance.readOnly || req.method !== "GET") return NextResponse.json({ error: f.maintenance.message || "در حال به‌روزرسانی" }, { status: 503 }); }
    else if (!f.maintenance.readOnly) return new NextResponse(`<!DOCTYPE html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>به‌روزرسانی</title><body style="font-family:system-ui;background:#131722;color:#d1d4dc;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center"><div><h2>در حال به‌روزرسانی</h2><p>${f.maintenance.message.replace(/[<>&"]/g, "")}</p><p><a style="color:#2962ff" href="/status">وضعیت سرویس</a></p></div>`, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "300" } });
  }
  // A staging copy must stay out of search engines whatever a page says about itself (SEO settings in the admin panel).
  if (f.noindex) return quiet();
}
export const config = { matcher: ["/((?!_next|fonts|icon|sw).*)"] };
