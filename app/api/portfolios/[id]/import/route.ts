// Import trades from a broker or exchange CSV export: preview first, then commit (spec §11).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/server/auth";
import { bad, limited, sameOrigin } from "@/lib/server/http";
import { owned, getTxs, addTxs } from "@/lib/portfolio/server";
import { importCsv, MAX_BYTES } from "@/lib/portfolio/importer";
import { heldAt, type Tx } from "@/lib/portfolio/calc";
import { findInstrument, INSTRUMENTS } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { watch } from "@/lib/tse/server";

const norm = (s: string) => s.replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, " ").trim();
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const id = (await ctx.params).id; if (!(await owned(u.id, id))) return bad("not found", 404);
  if (limited(`pimp:${u.id}`, 20, 600_000)) return bad("درخواست زیاد است", 429);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES * 1.5) return bad("فایل بزرگ‌تر از ۱ مگابایت است", 413);
  const p = z.object({ text: z.string().max(MAX_BYTES), commit: z.boolean().default(false), map: z.record(z.string().max(60), z.string().max(60)).default({}) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("فایل نامعتبر است");
  await syncInstruments(); const snap = await watch().catch(() => null);
  const bySym = new Map([...(snap?.rows ?? [])].filter((r) => r.kind === "stock" || r.kind === "call" || r.kind === "put").map((r) => [norm(r.symbol), `TSE_${r.insCode}`]));
  const resolve = (raw: string) => {
    const s = norm(raw); if (!s) return null;
    if (p.data.map[raw]) { const i = findInstrument(p.data.map[raw]); return i ? { symbol: i.symbol, factor: 1 } : null; }
    const tse = bySym.get(s); if (tse) { const i = findInstrument(tse); return i ? { symbol: i.symbol, factor: 1 } : null; }
    const up = s.toUpperCase().replace(/[\s\-_/]/g, "");
    const rial = /(RLS|IRR)$/.test(up); const base = up.replace(/(RLS|IRR)$/, "IRT");          // rial-quoted pairs (e.g. Nobitex) → toman
    const hit = findInstrument(base) ?? INSTRUMENTS.find((i) => i.nameFa === s || i.symbol === base);
    return hit ? { symbol: hit.symbol, factor: rial ? 0.1 : 1 } : null;
  };
  const r = importCsv(p.data.text, resolve); if (r.error) return bad(r.error);
  // sells must not exceed holdings at their date, counting earlier rows of the same file
  const existing = await getTxs(id); const accepted: Tx[] = [...existing];
  const ok = r.rows.filter((x) => x.tx).sort((a, b) => a.tx!.at - b.tx!.at);
  for (const x of ok) {
    if (x.tx!.side === "sell" && x.tx!.qty > heldAt(accepted, x.tx!.symbol, x.tx!.at) + 1e-9) { x.error = "فروش بیش از موجودی"; continue; }
    accepted.push({ ...x.tx!, id: `new${x.line}` });
  }
  const good = r.rows.filter((x) => x.tx && !x.error);
  const dup = (t: Omit<Tx, "id">) => existing.some((e) => e.symbol === t.symbol && e.side === t.side && Math.abs(e.at - t.at) < 60 && e.qty === t.qty && e.price === t.price);
  const fresh = good.filter((x) => !dup(x.tx!));
  if (p.data.commit) { if (!fresh.length) return bad("سطر تازه‌ای برای ثبت نیست"); await addTxs(id, fresh.map((x) => x.tx!)); }
  return NextResponse.json({ committed: p.data.commit ? fresh.length : 0, ok: fresh.length, duplicates: good.length - fresh.length, columns: r.columns,
    errors: r.rows.filter((x) => x.error).slice(0, 200).map((x) => ({ line: x.line, error: x.error, raw: x.raw, symbolIn: x.symbolIn })),
    unknown: [...new Set(r.rows.filter((x) => x.symbolIn).map((x) => x.symbolIn!))].slice(0, 50),
    preview: fresh.slice(0, 20).map((x) => ({ ...x.tx!, nameFa: findInstrument(x.tx!.symbol)?.nameFa ?? x.tx!.symbol })) });
}
