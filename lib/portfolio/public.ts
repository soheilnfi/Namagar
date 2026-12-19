import { positions, isManual, manualPrice } from "./calc";
import { analytics } from "./history";
import { findInstrument } from "../market/instruments";
import { syncInstruments } from "../market/instrumentsServer";
import { getQuote } from "../market/registry";
import { watch } from "../tse/server";
import type { Tx } from "./calc";

/** Weights in percent and returns in percent only — no quantities, prices paid or amounts. */
export async function publicView(txs: Tx[]) {
  await syncInstruments(); if (txs.some((t) => t.symbol.startsWith("TSE_"))) await watch().catch(() => null);
  const usd = (await getQuote("USDIRT").catch(() => null))?.last ?? NaN;
  const pos = [...positions(txs).values()].filter((p) => p.qty > 0);
  const vals = await Promise.all(pos.map(async (p) => {
    if (isManual(p.symbol)) return { label: "دارایی دستی", value: (manualPrice(txs, p.symbol) ?? p.avgCost) * p.qty };
    const i = findInstrument(p.symbol); const q = await getQuote(p.symbol).catch(() => null);
    return { label: i?.nameFa ?? p.symbol, symbol: p.symbol, value: (q?.last ?? 0) * p.qty * (i?.quote === "IRT" ? 1 : usd), pnlPct: q && p.avgCost ? (q.last / p.avgCost - 1) * 100 : null };
  }));
  const total = vals.reduce((a, v) => a + (Number.isFinite(v.value) ? v.value : 0), 0);
  const a = await analytics(txs);
  return {
    holdings: vals.map((v) => ({ label: v.label, symbol: "symbol" in v ? v.symbol : undefined, pct: total ? (v.value / total) * 100 : 0, pnlPct: "pnlPct" in v ? v.pnlPct : null })).sort((x, y) => y.pct - x.pct),
    twr: a?.twr ?? 0, curve: a?.curve.map((p) => ({ t: p.t, r: p.twr })) ?? [], monthly: a?.monthly ?? [], maxDrawdown: a?.risk.maxDrawdown ?? null, since: a?.curve[0]?.t ?? null,
  };
}
