import { tfAvailable } from "@/lib/market/types";
import SymbolIcon from "@/components/SymbolIcon";
import { getSeries } from "@/lib/market/registry";
import { findInstrument } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import type { Timeframe } from "@/lib/market/types";
import { Frame, Credit, MiniChart, nf, decOf, theme } from "@/components/embed/Embed";

export const dynamic = "force-dynamic";
const TFS: Timeframe[] = ["15m", "1h", "4h", "1D", "1W"];
export default async function Page({ params, searchParams }: { params: Promise<{ symbol: string }>; searchParams: Promise<Record<string, string>> }) {
  const { symbol } = await params; const q = await searchParams; await syncInstruments();
  const inst = findInstrument(decodeURIComponent(symbol)); const t = theme(q.theme);
  if (!inst) return <Frame t={t}><p className="emb-msg">نماد پیدا نشد</p></Frame>;
  const tf = (TFS.includes(q.tf as Timeframe) ? q.tf : "1D") as Timeframe;
  const bars = Math.min(300, Math.max(20, Number(q.bars) || 120));
  const type = q.type === "line" || q.type === "area" ? q.type : "candle";
  const s = await getSeries(inst.symbol, !tfAvailable(inst, tf) ? "1D" : tf, bars).catch(() => null);
  const c = s?.candles ?? []; const last = c[c.length - 1]; const first = c[0];
  const ch = last && first ? ((last.c - first.c) / first.c) * 100 : 0;
  return <Frame t={t} refresh={tf === "1D" || tf === "1W" ? 300 : 60}>
    <div className="emb-head"><SymbolIcon symbol={inst.symbol} name={inst.nameFa} market={inst.market} size={20} /><b>{inst.nameFa}</b><span className="muted" dir="ltr">{inst.symbol} · {tf}</span><span style={{ flex: 1 }} />
      {last && <><b>{nf(last.c, decOf(last.c, inst.decimals))}</b><span className={ch >= 0 ? "up" : "down"} dir="ltr">{ch >= 0 ? "+" : ""}{nf(ch, 2)}٪</span></>}</div>
    <div className="emb-chart"><MiniChart candles={c} type={type} /></div>
    <div className="emb-foot"><span className="muted">{s ? `منبع: ${s.source}` : "دیتا در دسترس نیست"}</span><Credit symbol={inst.symbol} /></div>
  </Frame>;
}
