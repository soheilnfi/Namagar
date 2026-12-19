// Server side of the dynamic symbol list: loads admin overrides and applies them (cached 15 s).
import { db } from "../server/db";
import { applyInstrumentOverrides, type InstrumentOverride } from "./instruments";

let at = 0; let inflight: Promise<void> | null = null;
export function invalidateInstruments() { at = 0; }
export async function syncInstruments() {
  if (Date.now() - at < 15_000) return;
  inflight ??= db.query("SELECT symbol, data, enabled, position FROM instruments_admin").then((r) => { applyInstrumentOverrides(r.rows as InstrumentOverride[]); at = Date.now(); })
    .catch(() => { at = Date.now() - 10_000; }).finally(() => { inflight = null; });
  return inflight;
}
