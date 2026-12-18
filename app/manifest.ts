import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "نماگر — چارت بازارهای مالی", short_name: "نماگر", lang: "fa", dir: "rtl",
    start_url: "/", display: "standalone", background_color: "#131722", theme_color: "#131722",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }, { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" }],
  };
}
