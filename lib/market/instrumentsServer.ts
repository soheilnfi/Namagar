// Server side of the dynamic symbol list: loads admin overrides and applies them (cached 15 s).
import { db } from "../server/db";
import { applyInstrumentOverrides, tseNames, type InstrumentOverride } from "./instruments";

let at = 0; let inflight: Promise<void> | null = null;
export function invalidateInstruments() { at = 0; }
let namesAt = 0;
/** Names of all exchange instruments (stored list), so a stock has its name even when the exchange is unreachable. */
async function syncNames() {
  if (Date.now() - namesAt < 10 * 60_000) return; namesAt = Date.now();
  const r = await db.query("SELECT ins_code, symbol, name FROM tse_symbols").catch(() => { namesAt = Date.now() - 9 * 60_000; return { rows: [] }; });
  for (const x of r.rows) if (!tseNames.has(x.ins_code)) tseNames.set(x.ins_code, `${x.symbol} — ${x.name}`);
}
export async function syncInstruments() {
  await syncNames();
  if (Date.now() - at < 15_000) return;
  inflight ??= db.query("SELECT symbol, data, enabled, position FROM instruments_admin").then((r) => { applyInstrumentOverrides(r.rows as InstrumentOverride[]); at = Date.now(); })
    .catch(() => { at = Date.now() - 10_000; }).finally(() => { inflight = null; });
  return inflight;
}
