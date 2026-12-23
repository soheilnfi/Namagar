// The full list of exchange instruments: what the market watch shows now, backed by the ones stored earlier.
import { db } from "../server/db";
import { tseNames } from "../market/instruments";
import { watch, boardOthers } from "./server";
import type { Listed } from "./parse";

export type TseSymbol = Listed & { value: number };
export const KIND_FA: Record<Listed["kind"], string> = { stock: "سهام", right: "حق تقدم", fund: "صندوق", bond: "اوراق", other: "سایر" };
const STALE_DAYS = 120; // not seen for this long: delisted or matured, no longer offered in search
let mem: { at: number; full: boolean; rows: TseSymbol[] } | null = null; let inflight: Promise<TseSymbol[]> | null = null; let savedAt = 0;

async function stored(): Promise<TseSymbol[]> {
  const r = await db.query("SELECT ins_code, symbol, name, kind, market FROM tse_symbols WHERE seen_at > now() - make_interval(days => $1)", [STALE_DAYS]).catch(() => ({ rows: [] }));
  return r.rows.map((x) => ({ insCode: x.ins_code, symbol: x.symbol, name: x.name, kind: x.kind, market: x.market, value: 0 }));
}
async function save(rows: TseSymbol[]) {
  const c = (f: (r: TseSymbol) => string) => rows.map(f);
  await db.query(`INSERT INTO tse_symbols(ins_code,symbol,name,kind,market) SELECT * FROM unnest($1::text[],$2::text[],$3::text[],$4::text[],$5::text[])
    ON CONFLICT (ins_code) DO UPDATE SET symbol=EXCLUDED.symbol, name=EXCLUDED.name, kind=EXCLUDED.kind, market=EXCLUDED.market, seen_at=now()`, [c((r) => r.insCode), c((r) => r.symbol), c((r) => r.name), c((r) => r.kind), c((r) => r.market)]);
}
/** All instruments except options. Never throws: with the exchange unreachable it returns the stored list. */
export async function tseSymbols(): Promise<TseSymbol[]> {
  if (mem && Date.now() - mem.at < (mem.full ? 10 * 60_000 : 60_000)) return mem.rows;
  inflight ??= (async () => {
    const [old, w, o] = await Promise.all([stored(), watch().catch(() => null), boardOthers().catch(() => null)]);
    const by = new Map(old.map((r) => [r.insCode, r])); const now: TseSymbol[] = [];
    for (const r of w?.rows ?? []) if (r.kind === "stock" || r.kind === "right") now.push({ insCode: r.insCode, symbol: r.symbol, name: r.name, kind: r.kind, market: r.market, value: r.value });
    now.push(...(o ?? []));
    for (const r of now) by.set(r.insCode, r);
    const rows = [...by.values()]; for (const r of rows) tseNames.set(r.insCode, `${r.symbol} — ${r.name}`);
    if (now.length && Date.now() - savedAt > 6 * 3600_000) { savedAt = Date.now(); save(now).catch((e) => { savedAt = 0; console.error("tse symbols", (e as Error).message); }); }
    mem = { at: Date.now(), full: !!w && !!o, rows }; return rows;
  })().finally(() => { inflight = null; });
  return inflight;
}
