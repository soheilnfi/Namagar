import { db } from "@/lib/server/db";
export async function GET(_: Request, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params; if (!/^[A-Z0-9_]{2,24}$/.test(symbol)) return new Response(null, { status: 404 });
  const x = (await db.query("SELECT mime, data FROM symbol_logos WHERE symbol=$1", [symbol])).rows[0]; if (!x) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(x.data), { headers: { "content-type": x.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
