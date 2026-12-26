// Share image of a page that is not an article: /og/<page>.png or /og/symbol-<SYMBOL>.png, drawn like the article covers.
import { NextRequest, NextResponse } from "next/server";
import { brand } from "@/lib/brand";
import { coverPng } from "@/lib/learn/cover";
import { findInstrument, MARKET_FA } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { getSetting } from "@/lib/server/settings";
import { FREE_PRICING, pageByOgKey } from "@/lib/seo/pages";

const MOTIF_OF: Record<string, string> = { crypto: "crypto", gold: "gold", metal: "gold", commodity: "gold", fx: "currency", stock: "bourse" };

export async function GET(_req: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const file = decodeURIComponent((await params).file); if (!file.endsWith(".png")) return new NextResponse("not found", { status: 404 });
  const key = file.slice(0, -4); let art: { title: string; category: string; chip: string } | null = null;
  const page = key === "pricing" && (await getSetting("billing")).freeForAll ? FREE_PRICING : pageByOgKey(key);
  if (page) art = { title: page.title, category: key.startsWith("tools-") ? "indicators" : "technical", chip: brand.name };
  else if (key.startsWith("symbol-")) {
    await syncInstruments(); const i = findInstrument(key.slice(7));
    if (i) art = { title: i.nameFa, category: MOTIF_OF[i.market] ?? "technical", chip: MARKET_FA[i.market] };
  }
  if (!art) return new NextResponse("not found", { status: 404 }); // only known pages: nobody can have us draw their own text
  const png = await coverPng({ slug: key, ...art, foot: `${brand.name}  ·  ابزار تحلیل، نه توصیه‌ی خرید و فروش` });
  return new NextResponse(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
