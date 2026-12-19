// White-label (spec §21, phase 5): one deployment per partner (broker or exchange). Everything a partner can
// change comes from env vars read on the server; with none set, the product is Namagar.
// The partner's own legal entity, licence and support details appear in the footer; Namagar's analysis
// disclaimer is always kept.
const hex = (v: string | undefined, d: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
const path = (v: string | undefined, d: string) => (v && /^\/[\w./-]+$/.test(v) ? v : d); // only files under /public
export const brand = {
  name: process.env.BRAND_NAME?.slice(0, 40) || "نماگر",
  tagline: process.env.BRAND_TAGLINE?.slice(0, 80) || "چارت و تحلیل بازارهای مالی",
  accent: hex(process.env.BRAND_ACCENT, "#2962ff"),
  accentHover: hex(process.env.BRAND_ACCENT_HOVER, "#1e53e5"),
  logo: process.env.BRAND_LOGO ? path(process.env.BRAND_LOGO, "") : "",
  icon: path(process.env.BRAND_ICON, "/icon.svg"),
  operator: process.env.BRAND_OPERATOR?.slice(0, 120) || "",   // e.g. "کارگزاری نمونه (سهامی خاص)، مجوز شماره‌ی …"
  support: process.env.BRAND_SUPPORT?.slice(0, 120) || "",
  poweredBy: process.env.BRAND_NAME ? process.env.BRAND_POWERED_BY !== "0" : false,
  // a partner can hide sections it does not offer, e.g. BRAND_HIDE=/ideas,/market-scripts
  hidden: (process.env.BRAND_HIDE ?? "").split(",").map((s) => s.trim()).filter((s) => /^\/[\w-]+$/.test(s)),
  // default broker shown first on /trade
  defaultAdapter: process.env.BRAND_ADAPTER || "",
};
export const isWhiteLabel = () => !!process.env.BRAND_NAME;
