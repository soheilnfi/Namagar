"use client";
// Multi-timeframe table in the chart's side panel: the technical summary of the same symbol on five timeframes.
import { useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, type Prefs } from "@/lib/fmt";
import type { MtfRow } from "@/lib/symbols/mtf";

const TF_FA: Record<string, string> = { "15m": "۱۵ دقیقه", "1h": "۱ ساعت", "4h": "۴ ساعت", "1D": "روزانه", "1W": "هفتگی" };
const cls = (s: number) => (s > 0.1 ? "up" : s < -0.1 ? "down" : "");
const TREND = ["زیر هر دو", "زیر یکی", "میان دو میانگین", "بالای یکی", "بالای هر دو"];
/** A five-step bar for a score between −1 and 1. */
function Meter({ v }: { v: number }) {
  const n = Math.max(-1, Math.min(1, v)); const w = Math.abs(n) * 50;
  return <span className="mtf-m" aria-hidden><i style={{ width: `${w}%`, [n >= 0 ? "left" : "right"]: "50%", background: n >= 0 ? "var(--up)" : "var(--down)" }} /></span>;
}
export default function Mtf({ symbol, prefs, tf, onTf }: { symbol: string; prefs: Prefs; tf: string; onTf: (tf: string) => void }) {
  const { data, error } = useJson<{ symbol: string; rows: MtfRow[]; all: { label: string; score: number; up: number; down: number; flat: number; agree: number } | null }>(`/api/chart/mtf?symbol=${encodeURIComponent(symbol)}`, 60_000);
  const d = data?.symbol === symbol ? data : null;
  return (
    <section className="spn">
      <div className="spn-h"><b>چند تایم‌فریم</b>{d?.all && <span className={cls(d.all.score)}>{d.all.label}</span>}</div>
      {!d && <p className="muted" style={{ fontSize: 12 }}>{error ?? "در حال دریافت…"}</p>}
      {d && <>
        <table className="mtf">
          <thead><tr><th>تایم‌فریم</th><th>جمع‌بندی</th><th className="num">RSI</th><th>قیمت و میانگین ۵۰ و ۲۰۰</th></tr></thead>
          <tbody>{d.rows.map((r) => (
            <tr key={r.tf} className={r.tf === tf ? "on" : ""} onClick={() => onTf(r.tf)} title="نمایش این تایم‌فریم روی چارت">
              <td>{TF_FA[r.tf] ?? r.tf}</td>
              <td><Meter v={r.score} /><span className={cls(r.score)}>{r.label}</span></td>
              <td className={`num ${r.rsi != null && r.rsi >= 70 ? "down" : r.rsi != null && r.rsi <= 30 ? "up" : ""}`}>{r.rsi == null ? "—" : fmtNum(r.rsi, prefs, 0)}</td>
              <td className={r.trend > 0 ? "up" : r.trend < 0 ? "down" : ""}>{TREND[r.trend + 2]}</td>
            </tr>))}</tbody>
        </table>
        {d.all && <p className="spn-note">{fmtNum(d.all.up, prefs, 0)} تایم‌فریم صعودی، {fmtNum(d.all.down, prefs, 0)} نزولی و {fmtNum(d.all.flat, prefs, 0)} خنثی. جمع‌بندی هر ردیف از همان ۲۰ نوسان‌گر و میانگین صفحه‌ی نماد است؛ توصیف وضعیت فعلی است، نه پیش‌بینی. آخرین کندل روزانه: {fmtPct(d.rows.find((r) => r.tf === "1D")?.changePct ?? 0, prefs)}.</p>}
      </>}
    </section>
  );
}
