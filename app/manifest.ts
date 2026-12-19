import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${brand.name} — ${brand.tagline}`, short_name: brand.name, lang: "fa", dir: "rtl",
    start_url: "/", display: "standalone", background_color: "#131722", theme_color: "#131722",
    icons: [{ src: brand.icon, sizes: "any", purpose: "any" }, { src: brand.icon, sizes: "any", purpose: "maskable" }],
  };
}
