"use client";
import Link from "next/link";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtInt, fmtPct, fmtCompact, fmtDateTime } from "@/lib/fmt";

type R = { c: string; s: string; n: string; secN: string; close: number; cp: number; val: number; net: number; q: number; tr: number };
type D = { at: number; breadth: { count: number; up: number; down: number; buyQueue: number; sellQueue: number; value: number; netIndividual: number };
  sectors: { sector: string; name: string; value: number; netIndividual: number; changePct: number }[]; rows: R[]; indices: { name: string; value: number; changePct: number }[] };

/** End-of-day summary, derived entirely from the market-watch snapshot. */
export default function DayReport() {
  const p = usePrefs();
  const { data, error } = useJson<D>("/api/tse/watch", 60_000);
  if (error) return <div className="panel down">{error}</div>;
  if (!data) return <><h1 className="page-title">گزارش پایان روز</h1><div className="panel muted">در حال دریافت…</div></>;
  const traded = data.rows.filter((r) => r.tr > 0 && r.val > 0);
  const top = (f: (r: R) => number, n = 10) => [...traded].sort((a, b) => f(b) - f(a)).slice(0, n);
  const b = data.breadth; const total = data.indices?.find((i) => i.name === "شاخص کل"); const eq = data.indices?.find((i) => i.name === "شاخص کل (هم وزن)");
  const list = (title: string, rows: R[], v: (r: R) => React.ReactNode) => (
    <div className="panel"><h2>{title}</h2><table className="t"><tbody>{rows.map((r) => (
      <tr key={r.c}><td><Link href={`/symbol/${r.c}`}><b>{r.s}</b></Link> <span className="muted" style={{ fontSize: 11 }}>{r.secN}</span></td><td className="num">{v(r)}</td></tr>))}</tbody></table></div>);
  const pc = (r: R) => <span className={r.cp >= 0 ? "up" : "down"}>{fmtPct(r.cp, p)}</span>;
  const money = (n: number) => <span className={n >= 0 ? "up" : "down"}>{fmtCompact(n, p)}</span>;
  const secs = [...data.sectors].sort((a, b) => b.netIndividual - a.netIndividual);
  return (
    <>
      <h1 className="page-title">گزارش پایان روز</h1>
      <p className="page-sub">خلاصه‌ی بازار سهام بورس و فرابورس از آخرین داده‌ها ({fmtDateTime(data.at / 1000, p)}). ارقام به تومان. این گزارش آماری است و توصیه‌ی خرید یا فروش نیست.</p>
      <div className="panel" style={{ marginBottom: 16, lineHeight: 2.1 }}>
        {total && <>شاخص کل با <b className={total.changePct >= 0 ? "up" : "down"}>{fmtPct(total.changePct, p)}</b> به <b className="num">{fmtInt(Math.round(total.value), p)}</b> رسید{eq && <> و شاخص هم‌وزن <b className={eq.changePct >= 0 ? "up" : "down"}>{fmtPct(eq.changePct, p)}</b> تغییر کرد</>}. </>}
        از {fmtInt(b.count, p)} نماد معامله‌شده، <b className="up">{fmtInt(b.up, p)}</b> نماد مثبت و <b className="down">{fmtInt(b.down, p)}</b> نماد منفی بسته شدند؛
        {" "}<b className="up">{fmtInt(b.buyQueue, p)}</b> صف خرید و <b className="down">{fmtInt(b.sellQueue, p)}</b> صف فروش داشتیم.
        {" "}ارزش معاملات سهام <b className="num">{fmtCompact(b.value, p)}</b> بود و خالص ورود پول حقیقی <b className={b.netIndividual >= 0 ? "up" : "down"}>{fmtCompact(b.netIndividual, p)}</b>.
        {secs[0] && <> بیشترین ورود پول حقیقی در صنعت «{secs[0].name}» و بیشترین خروج در «{secs[secs.length - 1].name}» بود.</>}
      </div>
      <div className="grid g3" style={{ marginBottom: 16 }}>
        {list("بیشترین رشد", top((r) => r.cp), pc)}
        {list("بیشترین افت", top((r) => -r.cp), pc)}
        {list("بیشترین ارزش معاملات", top((r) => r.val), (r) => fmtCompact(r.val, p))}
      </div>
      <div className="grid g3">
        {list("بیشترین ورود پول حقیقی", top((r) => r.net), (r) => money(r.net))}
        {list("بیشترین خروج پول حقیقی", top((r) => -r.net), (r) => money(r.net))}
        <div className="panel"><h2>جریان پول صنایع</h2><table className="t"><tbody>{[...secs.slice(0, 5), ...secs.slice(-5)].map((s) => (
          <tr key={s.sector}><td>{s.name}</td><td className="num">{money(s.netIndividual)}</td></tr>))}</tbody></table></div>
      </div>
    </>
  );
}
