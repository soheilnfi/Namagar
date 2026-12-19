import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { owned, getTxs, addTx, deleteTx, listPortfolios, getMeta, setMeta, updateTx, renamePortfolio } from "@/lib/portfolio/server";
import { positions, heldAt, isManual, manualPrice, type Tx } from "@/lib/portfolio/calc";
import { findInstrument, MARKET_FA } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { getQuote } from "@/lib/market/registry";
import { watch } from "@/lib/tse/server";

type Ctx = { params: Promise<{ id: string }> };
async function guard(ctx: Ctx) {
  const u = await currentUser(); if (!u) return { err: bad("unauthorized", 401) };
  const id = (await ctx.params).id;
  if (!(await owned(u.id, id))) return { err: bad("not found", 404) }; // same answer for "not yours" and "doesn't exist"
  return { u, id };
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const g = await guard(ctx); if ("err" in g) return g.err;
  await syncInstruments();
  const txs = await getTxs(g.id); const meta = await getMeta(g.id);
  const method = req.nextUrl.searchParams.get("method") === "fifo" ? "fifo" : req.nextUrl.searchParams.get("method") === "avg" ? "avg" : meta.method ?? "avg";
  const snap = txs.some((t) => t.symbol.startsWith("TSE_") || findInstrument(t.symbol)?.sources.some((s) => s.provider === "tsetmc")) ? await watch().catch(() => null) : null;
  const pos = [...positions(txs, method).values()];
  const usd = await getQuote("USDIRT").catch(() => null);
  const g18 = await getQuote("GERAM18").catch(() => null);
  const rows = await Promise.all(pos.map(async (p) => {
    const manual = isManual(p.symbol); const inst = manual ? null : findInstrument(p.symbol);
    const q = manual ? null : await getQuote(p.symbol).catch(() => null);
    // value everything in toman; USD/USDT quotes use the free-market dollar
    const fx = manual || inst?.quote === "IRT" ? 1 : usd?.last ?? NaN;
    const last = manual ? manualPrice(txs, p.symbol) ?? NaN : q?.last ?? NaN; const value = p.qty * last * fx;
    const code = inst?.sources.find((s) => s.provider === "tsetmc")?.ticker; const sector = code ? snap?.byCode.get(code)?.sectorName : undefined;
    return { ...p, nameFa: manual ? p.symbol.slice(2) : inst?.nameFa ?? p.symbol, quote: manual ? "IRT" : inst?.quote, market: manual ? "manual" : inst?.market ?? "other", sector: sector ?? null, manual,
      last, value, unrealized: p.qty ? (last - p.avgCost) * p.qty * fx : 0, realizedToman: p.realized * fx, incomeToman: p.income * fx, costToman: p.cost * fx, dayChangePct: q?.changePct ?? null };
  }));
  const total = rows.reduce((s, r) => s + (Number.isFinite(r.value) ? r.value : 0), 0);
  const by = (k: (r: (typeof rows)[number]) => string) => { const m = new Map<string, number>(); for (const r of rows) if (r.qty > 0 && Number.isFinite(r.value)) m.set(k(r), (m.get(k(r)) ?? 0) + r.value); return [...m.entries()].map(([key, v]) => ({ key, value: v, pct: total ? (v / total) * 100 : 0 })).sort((a, b) => b.value - a.value); };
  const name = (await listPortfolios(g.u.id)).find((x) => x.id === g.id)?.name;
  const pending = txs.filter((t) => t.side === "dividend" && t.paid === false).map((t) => ({ id: t.id, symbol: t.symbol, nameFa: findInstrument(t.symbol)?.nameFa ?? t.symbol, at: t.at, amount: t.qty * t.price }));
  return NextResponse.json({
    name, method, meta: { targets: meta.targets ?? {}, shareToken: meta.shareToken, shareProfile: meta.shareProfile, currency: meta.currency ?? "toman" },
    txs: txs.sort((a, b) => b.at - a.at).map((t) => ({ ...t, nameFa: isManual(t.symbol) ? t.symbol.slice(2) : findInstrument(t.symbol)?.nameFa ?? t.symbol })), rows,
    allocation: { market: by((r) => (r.manual ? "دستی" : MARKET_FA[r.market as keyof typeof MARKET_FA] ?? r.market)), sector: by((r) => r.sector ?? (r.market === "stock" ? "نامشخص" : MARKET_FA[r.market as keyof typeof MARKET_FA] ?? "دستی")) },
    pending, usdIrt: usd?.last ?? null, gold18: g18?.last ?? null,
    total: { toman: total, usd: usd ? total / usd.last : null, gold18Grams: g18 ? total / g18.last : null,
      cost: rows.reduce((s, r) => s + r.costToman, 0), unrealized: rows.reduce((s, r) => s + r.unrealized, 0), realized: rows.reduce((s, r) => s + r.realizedToman, 0), income: rows.reduce((s, r) => s + r.incomeToman, 0) },
    asOf: Math.floor(Date.now() / 1000),
  }, { headers: { "Cache-Control": "no-store" } });
}

const Journal = { note: z.string().max(500).optional(), tags: z.array(z.string().trim().min(1).max(24)).max(8).optional(), strategy: z.string().trim().max(40).optional(),
  reason: z.string().max(1000).optional(), chart: z.string().max(200).regex(/^\/(chart|s)\/[\w%=.-]+([?#][\w%=&.,-]*)?$/).optional() };
const TxS = z.object({ symbol: z.string().max(60), side: z.enum(["buy", "sell", "dividend", "bonus", "mark"]), qty: z.number().positive().finite(), price: z.number().min(0).finite(),
  fee: z.number().min(0).finite().default(0), tax: z.number().min(0).finite().optional(), at: z.number().int().min(946684800).max(4102444800), paid: z.boolean().optional(), ...Journal });
/** Symbol for a manual asset (deposit, property, physical coin…): "M:<name>". */
const manualSym = (s: string) => { const n = s.slice(2).replace(/[\u0000-\u001f‪-‮⁦-⁩]/g, "").trim().slice(0, 40); return n ? `M:${n}` : null; };
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const g = await guard(ctx); if ("err" in g) return g.err;
  const p = TxS.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر است");
  const d = p.data;
  let symbol: string;
  if (d.symbol.startsWith("M:")) { const m = manualSym(d.symbol); if (!m) return bad("نام دارایی دستی لازم است"); symbol = m; if (d.side === "dividend" || d.side === "bonus") return bad("برای دارایی دستی فقط خرید، فروش و ارزش‌گذاری"); }
  else { await syncInstruments(); if (d.symbol.startsWith("TSE_")) await watch().catch(() => null); const inst = findInstrument(d.symbol); if (!inst) return bad("نماد ناشناخته است"); symbol = inst.symbol; if (d.side === "mark") return bad("ارزش‌گذاری دستی فقط برای دارایی دستی است"); }
  if (d.price <= 0 && d.side !== "bonus") return bad("قیمت را وارد کنید");
  if (d.at > Date.now() / 1000 + 3600 && !(d.side === "dividend" && d.paid === false)) return bad("تاریخ در آینده است");
  const txs = await getTxs(g.id);
  if (d.side === "sell" && d.qty > heldAt(txs, symbol, d.at) + 1e-9) return bad("مقدار فروش از موجودی آن تاریخ بیشتر است");
  if (d.side === "mark" && !txs.some((t) => t.symbol === symbol)) return bad("اول خرید این دارایی را ثبت کنید");
  return NextResponse.json({ id: await addTx(g.id, { ...d, symbol }) });
}
/** Edit a transaction's journal (note, tags, strategy, reason, chart link), mark a dividend paid, or change portfolio settings. */
const Patch = z.union([
  z.object({ tx: z.string().uuid(), paid: z.boolean().optional(), ...Journal }),
  z.object({ settings: z.object({ name: z.string().trim().min(1).max(60).optional(), method: z.enum(["avg", "fifo"]).optional(), currency: z.enum(["toman", "usd", "gold"]).optional(),
    targets: z.record(z.string().max(60), z.number().min(0).max(100)).optional(), share: z.enum(["off", "link", "profile"]).optional() }) }),
]);
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const g = await guard(ctx); if ("err" in g) return g.err;
  const p = Patch.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر است");
  if ("tx" in p.data) {
    const { tx: id, ...j } = p.data; const t = (await getTxs(g.id)).find((x) => x.id === id); if (!t) return bad("not found", 404);
    const { id: _id, ...rest } = t as Tx; return (await updateTx(g.id, id, { ...rest, ...j })) ? NextResponse.json({ ok: true }) : bad("not found", 404);
  }
  const s = p.data.settings;
  if (s.targets && Object.values(s.targets).reduce((a, b) => a + b, 0) > 100.001) return bad("جمع وزن‌های هدف از ۱۰۰٪ بیشتر است");
  if (s.name) await renamePortfolio(g.id, s.name);
  if (s.method || s.targets || s.currency) await setMeta(g.id, { ...(s.method && { method: s.method }), ...(s.targets && { targets: s.targets }), ...(s.currency && { currency: s.currency }) });
  if (s.share) {
    if (s.share === "off") await db.query("UPDATE portfolios SET share_token=NULL, share_profile=false WHERE id=$1", [g.id]);
    else await db.query("UPDATE portfolios SET share_token=COALESCE(share_token,$2), share_profile=$3 WHERE id=$1", [g.id, randomBytes(12).toString("base64url"), s.share === "profile"]);
  }
  const m = await getMeta(g.id); return NextResponse.json({ ok: true, shareToken: m.shareToken, shareProfile: m.shareProfile });
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const g = await guard(ctx); if ("err" in g) return g.err;
  await deleteTx(g.id, req.nextUrl.searchParams.get("tx") || "");
  return NextResponse.json({ ok: true });
}
