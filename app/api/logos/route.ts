// Stylesheet that lays each uploaded logo over the drawn badge of its symbol. Only symbols that have one appear,
// so pages never ask for a missing image.
import { db } from "@/lib/server/db";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { tseCode } from "@/lib/market/instruments";
export const dynamic = "force-dynamic";
export async function GET() {
  await syncInstruments();
  const r = await db.query("SELECT symbol, extract(epoch FROM updated_at)::bigint AS v FROM symbol_logos ORDER BY symbol LIMIT 3000").catch(() => ({ rows: [] as { symbol: string; v: string }[] }));
  const css = r.rows.filter((x) => /^[A-Z0-9_]{2,24}$/.test(x.symbol)).map((x) => {
    const code = tseCode(x.symbol); // a stock is reachable by its short name and by its exchange code
    return `${[...new Set([x.symbol, ...(code ? [`TSE_${code}`] : [])])].map((s) => `.sl-${s}`).join(",")}{display:block;background-image:url(/api/logos/${x.symbol}?v=${x.v})}`;
  }).join("\n");
  return new Response(css, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" } });
}
