// White-label: sections a partner turned off (BRAND_HIDE) redirect to the home page.
import { NextResponse, type NextRequest } from "next/server";
const hidden = (process.env.BRAND_HIDE ?? "").split(",").map((s) => s.trim()).filter((s) => /^\/[\w-]+$/.test(s));
export function middleware(req: NextRequest) {
  const p = req.nextUrl.pathname;
  if (hidden.some((h) => p === h || p.startsWith(h + "/") || p.startsWith("/api" + h))) return p.startsWith("/api") ? NextResponse.json({ error: "not available" }, { status: 404 }) : NextResponse.redirect(new URL("/", req.url));
}
export const config = { matcher: ["/((?!_next|fonts|icon|sw).*)"] };
