// Symbols: built-in list plus overrides (rename, decimals, source order, hide) and new symbols on any supported provider.
import { TIMEFRAMES } from "@/lib/market/types";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
import { BUILTIN, INSTRUMENTS } from "@/lib/market/instruments";
import { invalidateInstruments, syncInstruments } from "@/lib/market/instrumentsServer";
import { getSeries } from "@/lib/market/registry";

const PROVIDERS = ["binance", "nobitex", "wallex", "tgju", "tsetmc"] as const;
export async function GET(req: NextRequest) {
  const s = await staff(req, "symbols"); if (isErr(s)) return s;
  invalidateInstruments(); await syncInstruments();
  const over = (await db.query("SELECT symbol, data, enabled, position, updated_at FROM instruments_admin")).rows;
  const fresh = (await db.query("SELECT symbol, tf, extract(epoch FROM max(t))::bigint AS last FROM candles GROUP BY symbol, tf").catch(() => ({ rows: [] }))).rows;
  const all = [...BUILTIN.map((b) => b.symbol), ...over.filter((o) => !BUILTIN.some((b) => b.symbol === o.symbol)).map((o) => o.symbol)];
  const rows = all.map((sym) => {
    const live = INSTRUMENTS.find((i) => i.symbol === sym); const o = over.find((x) => x.symbol === sym); const b = BUILTIN.find((x) => x.symbol === sym);
    return { symbol: sym, builtin: !!b, enabled: !!live, overridden: !!o, inst: live ?? { ...(b ?? {}), ...(o?.data ?? {}) }, position: o?.position ?? null,
      lastCandle: fresh.filter((f) => f.symbol === sym).map((f) => ({ tf: f.tf, last: Number(f.last) })) };
  });
  return NextResponse.json({ rows, providers: PROVIDERS });
}
const Inst = z.object({ nameFa: z.string().trim().min(1).max(80), market: z.enum(["crypto", "gold", "fx", "metal", "stock"]), quote: z.enum(["USDT", "IRT", "USD"]),
  decimals: z.number().int().min(0).max(8), tradingHours: z.enum(["24x7", "tse"]), timeframes: z.array(z.enum(TIMEFRAMES as unknown as [string, ...string[]])).optional(),
  sources: z.array(z.object({ provider: z.enum(PROVIDERS), ticker: z.string().trim().min(1).max(40).regex(/^[\w:.-]+$/) })).min(1).max(4) });
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("save"), symbol: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,24}$/), data: Inst, enabled: z.boolean(), position: z.number().int().min(0).max(10000) }),
  z.object({ act: z.literal("toggle"), symbol: z.string().max(24), enabled: z.boolean() }),
  z.object({ act: z.literal("reset"), symbol: z.string().max(24) }),
  z.object({ act: z.literal("test"), symbol: z.string().max(24) }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "symbols"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "ورودی نامعتبر: " + p.error.issues[0]?.path.join(".") }, { status: 400 });
  const d = p.data;
  if (d.act === "test") { // fetch a few candles through the normal source chain
    try { const r = await getSeries(d.symbol, "1D", 5); return NextResponse.json({ ok: true, source: r.source, last: r.candles.at(-1) }); }
    catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }); }
  }
  const before = (await db.query("SELECT data, enabled, position FROM instruments_admin WHERE symbol=$1", [d.symbol])).rows[0] ?? null;
  if (d.act === "save") await db.query(`INSERT INTO instruments_admin(symbol,data,enabled,position,updated_at) VALUES($1,$2,$3,$4,now())
    ON CONFLICT (symbol) DO UPDATE SET data=EXCLUDED.data, enabled=EXCLUDED.enabled, position=EXCLUDED.position, updated_at=now()`, [d.symbol, JSON.stringify(d.data), d.enabled, d.position]);
  if (d.act === "toggle") {
    const pos = BUILTIN.findIndex((x) => x.symbol === d.symbol);
    await db.query(`INSERT INTO instruments_admin(symbol,data,enabled,position) VALUES($1,$2,$3,$4) ON CONFLICT (symbol) DO UPDATE SET enabled=EXCLUDED.enabled, updated_at=now()`, [d.symbol, "{}", d.enabled, pos < 0 ? 1000 : pos]);
  }
  if (d.act === "reset") await db.query("DELETE FROM instruments_admin WHERE symbol=$1", [d.symbol]);
  await adminLog(s, `symbol.${d.act}`, `symbol:${d.symbol}`, before, d.act === "reset" ? null : d);
  invalidateInstruments(); await syncInstruments(); return NextResponse.json({ ok: true });
}
