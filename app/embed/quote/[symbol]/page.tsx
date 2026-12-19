import SymbolIcon from "@/components/SymbolIcon";
import { getSeries } from "@/lib/market/registry";
import { findInstrument } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { Frame, Credit, MiniChart, nf, decOf, theme } from "@/components/embed/Embed";

export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ symbol: string }>; searchParams: Promise<Record<string, string>> }) {
  const { symbol } = await params; const q = await searchParams; await syncInstruments(); const t = theme(q.theme);
  const inst = findInstrument(decodeURIComponent(symbol));
  if (!inst) return <Frame t={t}><p className="emb-msg">نماد پیدا نشد</p></Frame>;
  const s = await getSeries(inst.symbol, "1D", 31).catch(() => null); const c = s?.candles ?? [];
  const last = c[c.length - 1], prev = c[c.length - 2]; const ch = last && prev ? ((last.c - prev.c) / prev.c) * 100 : 0;
  return <Frame t={t}>
    <div className="emb-card">
      <div className="emb-head"><SymbolIcon symbol={inst.symbol} name={inst.nameFa} market={inst.market} size={20} /><b>{inst.nameFa}</b><span style={{ flex: 1 }} /><Credit symbol={inst.symbol} /></div>
      {last ? <div className="emb-big"><b>{nf(last.c, decOf(last.c, inst.decimals))}</b><span className={ch >= 0 ? "up" : "down"} dir="ltr">{ch >= 0 ? "+" : ""}{nf(ch, 2)}٪</span></div> : <p className="emb-msg">دیتا در دسترس نیست</p>}
      <div style={{ height: 60 }}><MiniChart candles={c} type="area" w={300} h={60} /></div>
      <div className="muted" style={{ fontSize: 10 }}>۳۰ روز اخیر{s ? ` · ${s.source}` : ""}</div>
    </div>
  </Frame>;
}
