import { readFileSync } from "node:fs";

// Licensed icons (Iconly) stay out of the public repo, like the font. When licensed/iconly.json is there at build time
// its icons are used; without it the site falls back to its own drawings in components/icons.tsx.
const icons = (() => { try { return JSON.stringify(JSON.parse(readFileSync(new URL("./licensed/iconly.json", import.meta.url), "utf8"))); } catch { return "{}"; } })();

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_ICONS: icons },
  output: process.env.NEXT_STANDALONE ? "standalone" : undefined,
  // /learn/<slug>.md is the plain-Markdown form of an article (for AI assistants); the page itself stays canonical
  async rewrites() { return [{ source: "/learn/:slug([^/]+)\\.md", destination: "/learn/:slug/md" }]; },
  async headers() {
    return [{
      // everything except /embed/* (widgets, framed by other sites; the middleware sets frame-ancestors)
      source: "/:path((?!embed/).*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
