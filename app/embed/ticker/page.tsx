import SymbolIcon from "@/components/SymbolIcon";
import { getQuote } from "@/lib/market/registry";
import { findInstrument } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { Frame, Credit, nf, decOf, theme } from "@/components/embed/Embed";

export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams; await syncInstruments(); const t = theme(q.theme);
  const list = (q.symbols || "USDTIRT,USDIRT,GERAM18,SEKKEH,BTCUSDT").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const rows = (await Promise.all(list.map(async (s) => { const i = findInstrument(s); if (!i) return null; const r = await getQuote(i.symbol).catch(() => null); return r ? { i, r } : null; }))).filter(Boolean);
  return <Frame t={t}>
    <div className="emb-ticker">{rows.map((x) => <a key={x!.i.symbol} className="emb-tk" href={`/chart/${x!.i.symbol}`} target="_blank" rel="noopener">
      <SymbolIcon symbol={x!.i.symbol} name={x!.i.nameFa} market={x!.i.market} size={18} /><span>{x!.i.nameFa.split(/[(/]/)[0].trim()}</span><b>{nf(x!.r.last, decOf(x!.r.last, x!.i.decimals))}</b>
      <span className={x!.r.changePct >= 0 ? "up" : "down"} dir="ltr">{x!.r.changePct >= 0 ? "+" : ""}{nf(x!.r.changePct, 2)}٪</span></a>)}
      <Credit /></div>
  </Frame>;
}
