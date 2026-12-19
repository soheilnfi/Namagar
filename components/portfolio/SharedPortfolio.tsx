"use client";
import Link from "next/link";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum } from "@/lib/fmt";
import Lines, { PALETTE } from "./Lines";

type V = { name: string; author: string; handle: string | null; holdings: { label: string; symbol?: string; pct: number; pnlPct: number | null }[]; twr: number; curve: { t: number; r: number }[]; maxDrawdown: number | null; since: number | null };
export default function SharedPortfolio({ token }: { token: string }) {
  const p = usePrefs(); const d = useJson<V>(`/api/portfolios/shared/${encodeURIComponent(token)}`);
  const N = (n: number | null | undefined, dd = 1) => (n == null || !Number.isFinite(n) ? "—" : fmtNum(n, p, dd));
  if (d.error) return <div className="panel">{d.error}</div>;
  const v = d.data; if (!v) return <p className="muted">در حال بارگذاری…</p>;
  return <>
    <h1 className="page-title">{v.name}</h1>
    <p className="page-sub">پرتفوی عمومیِ {v.handle ? <Link href={`/u/${v.handle}`}>{v.author}</Link> : v.author} — فقط وزن‌ها و بازده درصدی؛ هیچ مبلغی نمایش داده نمی‌شود. این صفحه توصیه‌ی سرمایه‌گذاری نیست.</p>
    <div className="grid g4" style={{ marginBottom: 16 }}>
      <div className="panel stat"><div className="k">بازده وزنی زمانی</div><div className={`v ${v.twr >= 0 ? "up" : "down"}`}>{N(v.twr, 2)}٪</div><div className="note">{v.since ? `از ${new Date(v.since * 1000).toLocaleDateString("fa-IR")}` : ""}</div></div>
      <div className="panel stat"><div className="k">بیشترین افت</div><div className="v down">{N(v.maxDrawdown)}٪</div></div>
      <div className="panel stat"><div className="k">تعداد دارایی</div><div className="v">{N(v.holdings.length, 0)}</div></div>
    </div>
    <div className="grid g2">
      <div className="panel"><h2>ترکیب</h2>{v.holdings.map((h, i) => <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, marginBottom: 6 }}>
        <span style={{ width: 150 }}>{h.symbol ? <Link href={`/chart/${h.symbol}`}>{h.label}</Link> : h.label}</span>
        <span style={{ flex: 1, background: "var(--panel2)", height: 8, borderRadius: 4 }}><span style={{ display: "block", width: `${Math.min(100, h.pct)}%`, height: 8, borderRadius: 4, background: PALETTE[i % PALETTE.length] }} /></span>
        <span className="num" style={{ width: 50 }}>{N(h.pct)}٪</span><span className={`num ${(h.pnlPct ?? 0) >= 0 ? "up" : "down"}`} style={{ width: 60 }}>{h.pnlPct == null ? "" : `${N(h.pnlPct)}٪`}</span></div>)}</div>
      <div className="panel"><h2>منحنی بازده</h2><Lines series={[{ key: "p", fa: "بازده", pts: v.curve.map((x) => ({ t: x.t, v: x.r })), color: PALETTE[0], bold: true }]} fmt={(n) => N(n)} /></div>
    </div>
  </>;
}
