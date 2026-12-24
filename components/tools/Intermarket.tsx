"use client";
// The main markets next to each other: what each did over the period (start = 100) and how closely their daily
// returns moved together. Correlation is a measure of the past period only and says nothing about cause.
import { useState } from "react";
import Link from "next/link";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtTime } from "@/lib/fmt";
import TimeChart from "@/components/TimeChart";

type A = { key: string; fa: string; link: string | null; usd: boolean };
type Data = { days: number; unit: "irt" | "own"; failed: string[]; min: number; from: number; to: number; assets: A[]; matrix: (number | null)[][]; shared: (number | null)[][];
  perf: { key: string; fa: string; pts: { t: number; v: number }[]; chgPct: number | null }[] };
const PERIODS: [number, string][] = [[30, "۳۰ روز"], [90, "۹۰ روز"], [180, "۱۸۰ روز"], [365, "یک سال"]];
const COLORS = ["#2962ff", "#f59e0b", "#e6b800", "#10b981", "#94a3b8", "#ef4444", "#8b5cf6", "#f97316", "#06b6d4", "#ec4899", "#84cc16", "#64748b"];
/** Cell tint: green for moving together, red for moving apart, stronger with the size of the number. */
const heat = (r: number | null) => (r == null ? undefined : `color-mix(in srgb, var(${r >= 0 ? "--up" : "--down"}) ${Math.round(Math.min(1, Math.abs(r)) * 55)}%, transparent)`);

export default function Intermarket() {
  const p = usePrefs();
  const [days, setDays] = useState(90); const [unit, setUnit] = useState<"irt" | "own">("irt");
  const { data: raw, error } = useJson<Data>(`/api/tools/intermarket?days=${days}&unit=${unit}`, 5 * 60_000);
  const data = raw?.days === days ? raw : null;
  const when = (t: number) => fmtTime(t, p, false);
  const perf = data ? [...data.perf].filter((x) => x.pts.length > 1) : []; const ranked = [...perf].sort((a, b) => (b.chgPct ?? 0) - (a.chgPct ?? 0));
  const color = (key: string) => COLORS[(data?.assets.findIndex((a) => a.key === key) ?? 0) % COLORS.length];
  // strongest pairs in words, so the table does not have to be read cell by cell
  const pairs = data ? data.assets.flatMap((a, i) => data.assets.slice(i + 1).map((b, k) => ({ a: a.fa, b: b.fa, r: data.matrix[i][i + 1 + k] }))).filter((x): x is { a: string; b: string; r: number } => x.r != null).sort((x, y) => y.r - x.r) : [];
  const seg = (on: boolean, fa: string, f: () => void, k: string | number) => <button key={k} className={on ? "on" : ""} onClick={f}>{fa}</button>;
  return (
    <>
      <h1 className="page-title">نگاه بین‌بازاری</h1>
      <p className="page-sub">دلار، طلا، سکه، رمزارز و بورس کنار هم: هر کدام در این بازه چقدر تغییر کرده و بازده روزانه‌شان چقدر هم‌جهت بوده است. همبستگی فقط هم‌حرکتیِ همین بازه را می‌گوید، نه علت را و نه آینده را.</p>
      <div className="tabs-row" style={{ gap: 10, paddingBottom: 10 }}>
        <span className="segbar">{PERIODS.map(([k, fa]) => seg(days === k, fa, () => setDays(k), k))}</span>
        <span className="segbar" title="دارایی‌های دلاری به تومان تبدیل شوند یا نه">{seg(unit === "irt", "همه به تومان", () => setUnit("irt"), "i")}{seg(unit === "own", "ارز خودِ دارایی", () => setUnit("own"), "o")}</span>
      </div>
      {error && !data && <div className="panel down">داده در دسترس نیست: {error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && <>
        {data.unit !== unit && <p className="note" style={{ marginTop: 0 }}>نرخ دلار آزاد در دسترس نبود؛ هر دارایی با ارز خودش سنجیده شده است.</p>}
        {data.failed.length > 0 && <p className="note" style={{ marginTop: 0 }}>قیمت این دارایی‌ها دریافت نشد و در جدول نیستند: {data.failed.join("، ")}.</p>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <div className="panel" style={{ flex: "3 1 440px", minWidth: 0 }}><h2>عملکرد از ابتدای بازه (روز اول = ۱۰۰)</h2>
            <TimeChart height={300} series={perf.map((x) => ({ key: x.key, fa: x.fa, color: color(x.key), pts: x.pts }))} fmt={(n) => fmtNum(n, p, 1)} when={when} baseline={100} />
            <p className="note">از <bdi>{when(data.from)}</bdi> تا <bdi>{when(data.to)}</bdi>. {data.unit === "irt" ? "دارایی‌های دلاری (انس، بیت‌کوین، اتریوم) با نرخ دلار آزادِ همان روز به تومان تبدیل شده‌اند؛ پس همه‌ی خط‌ها بازده برای دارنده‌ی تومان است." : "هر دارایی با ارز خودش: دارایی‌های دلاری به دلار و بقیه به تومان."} با کلیک روی نام هر دارایی خطش پنهان می‌شود.</p>
          </div>
          <div className="panel" style={{ flex: "1 1 240px", minWidth: 0 }}><h2>تغییر در بازه</h2>
            <table className="t"><tbody>{ranked.map((x) => { const a = data.assets.find((y) => y.key === x.key); return (
              <tr key={x.key}><td><i style={{ display: "inline-block", width: 9, height: 9, borderRadius: 3, background: color(x.key), marginInlineEnd: 7 }} />{a?.link ? <Link href={a.link}>{x.fa}</Link> : x.fa}</td>
                <td className={`num ${(x.chgPct ?? 0) > 0 ? "up" : (x.chgPct ?? 0) < 0 ? "down" : ""}`}>{x.chgPct == null ? "—" : fmtPct(x.chgPct, p)}</td></tr>); })}</tbody></table>
          </div>
        </div>
        <div className="panel scroll-x" style={{ marginTop: 12 }}>
          <h2>همبستگی بازده روزانه</h2>
          <table className="t" style={{ textAlign: "center" }}>
            <thead><tr><th />{data.assets.map((a) => <th key={a.key} className="num" style={{ whiteSpace: "nowrap", fontSize: 11.5 }}>{a.fa}</th>)}</tr></thead>
            <tbody>{data.assets.map((a, i) => <tr key={a.key}><th style={{ textAlign: "start", whiteSpace: "nowrap", fontWeight: 600 }}>{a.fa}</th>
              {data.assets.map((b, j) => { const r = data.matrix[i][j]; return i === j ? <td key={b.key} className="num muted">—</td>
                : <td key={b.key} className="num" style={{ background: heat(r), fontWeight: r != null && Math.abs(r) >= 0.7 ? 800 : 500 }} title={r == null ? `روزهای مشترک کافی نیست (${fmtNum(data.shared[i][j] ?? 0, p, 0)} از ${fmtNum(data.min, p, 0)})` : `${a.fa} و ${b.fa}: ${fmtNum(data.shared[i][j] ?? 0, p, 0)} بازده‌ی مشترک`}>
                  {r == null ? <span className="muted">؟</span> : <bdi>{r < 0 ? "−" : ""}{fmtNum(Math.abs(r), p, 2)}</bdi>}</td>; })}</tr>)}</tbody>
          </table>
          {pairs.length > 1 && <p style={{ fontSize: 12.5, lineHeight: 2, margin: "10px 0 0" }}>هم‌جهت‌ترین جفت در این بازه <b>{pairs[0].a}</b> و <b>{pairs[0].b}</b> بوده‌اند ({pairs[0].r < 0 ? "−" : ""}{fmtNum(Math.abs(pairs[0].r), p, 2)}) و کم‌ارتباط‌ترین یا ناهم‌جهت‌ترین <b>{pairs[pairs.length - 1].a}</b> و <b>{pairs[pairs.length - 1].b}</b> ({pairs[pairs.length - 1].r < 0 ? "−" : ""}{fmtNum(Math.abs(pairs[pairs.length - 1].r), p, 2)}).</p>}
          <p className="note">عدد بین −۱ و ۱ است: نزدیک ۱ یعنی بازده‌ها هم‌جهت بوده‌اند، نزدیک صفر یعنی بی‌ارتباط، منفی یعنی خلاف جهت. بازده از یک روز مشترک تا روز مشترک بعدی حساب می‌شود (بازارهای ایران جمعه‌ها تعطیل‌اند و رمزارز نه)، و جفتی که کمتر از {fmtNum(data.min, p, 0)} بازده‌ی مشترک دارد با «؟» نشان داده می‌شود. {data.unit === "irt" && "وقتی همه به تومان سنجیده می‌شوند، نوسان دلار در همه‌ی دارایی‌های دلاری هست و همبستگی‌شان با دلار را بالا می‌برد؛ برای دیدن رابطه‌ی خودِ دارایی‌ها «ارز خودِ دارایی» را انتخاب کنید."}</p>
        </div>
      </>}
    </>
  );
}
