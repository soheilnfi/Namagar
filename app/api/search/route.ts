import { syncInstruments } from "@/lib/market/instrumentsServer";
import { NextRequest, NextResponse } from "next/server";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { watch } from "@/lib/tse/server";
import { normalizeFa } from "@/lib/fmt";
import { limited, ip } from "@/lib/server/http";

/** Header search: curated instruments plus Tehran stocks and funds by ticker or name. */
export async function GET(req: NextRequest) {
  await syncInstruments();
  if (limited(`search:${ip(req)}`, 120, 60_000)) return NextResponse.json([], { status: 429 });
  const q = normalizeFa((req.nextUrl.searchParams.get("q") || "").trim()).slice(0, 30); if (!q) return NextResponse.json([]);
  const up = q.toUpperCase();
  const cur = INSTRUMENTS.filter((i) => i.symbol.includes(up) || normalizeFa(i.nameFa).includes(q)).slice(0, 6)
    .map((i) => ({ label: i.nameFa, sub: i.symbol, href: `/chart/${i.symbol}`, kind: i.market }));
  const tse = await watch().then((s) => s.rows
    .filter((r) => (r.kind === "stock" || r.kind === "other") && (normalizeFa(r.symbol).startsWith(q) || normalizeFa(r.name).includes(q)))
    .sort((a, b) => Number(normalizeFa(b.symbol) === q) - Number(normalizeFa(a.symbol) === q) || b.value - a.value).slice(0, 8)
    .map((r) => ({ label: r.symbol, sub: r.name, href: `/symbol/${r.insCode}`, kind: "stock" }))).catch(() => []);
  return NextResponse.json([...tse, ...cur], { headers: { "Cache-Control": "private, max-age=30" } });
}
