"use client";
import SymbolIcon from "@/components/SymbolIcon";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Treemap from "./Treemap";
import MiniChart from "@/components/MiniChart";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtInt, fmtPct, fmtCompact, fmtDateTime, normalizeFa } from "@/lib/fmt";

type R = { c: string; s: string; n: string; sec: string; secN: string; mk: string; last: number; close: number; lp: number; cp: number; vol: number; val: number; tr: number; cap: number; pe: number | null; bp: number | null; net: number; ib: number; q: number };
type Sec = { sector: string; name: string; value: number; netIndividual: number; cap: number; changePct: number; n: number };
type Idx = { insCode: string; name: string; value: number; change: number; changePct: number };
type D = { at: number; indices: Idx[]; overall: { t: number; v: number }[]; breadth: { count: number; up: number; down: number; buyQueue: number; sellQueue: number; value: number; netIndividual: number }; sectors: Sec[]; rows: R[] };
const COLS: { k: keyof R; fa: string; f: "n" | "p" | "c" | "x" }[] = [
  { k: "last", fa: "آخرین", f: "n" }, { k: "lp", fa: "٪ آخرین", f: "p" }, { k: "close", fa: "پایانی", f: "n" }, { k: "cp", fa: "٪ پایانی", f: "p" },
  { k: "val", fa: "ارزش معاملات", f: "c" }, { k: "vol", fa: "حجم", f: "c" }, { k: "bp", fa: "قدرت خریدار حقیقی", f: "x" }, { k: "net", fa: "ورود پول حقیقی", f: "c" },
  { k: "cap", fa: "ارزش بازار", f: "c" }, { k: "pe", fa: "P/E", f: "x" },
];

export default function MarketWatch() {
  const p = usePrefs(); const router = useRouter();
  const { data, error } = useJson<D>("/api/tse/watch", 30_000);
  const [q, setQ] = useState(""); const [sec, setSec] = useState(""); const [sort, setSort] = useState<{ k: keyof R; d: 1 | -1 }>({ k: "val", d: -1 });
  const [map, setMap] = useState<"sector" | "symbol">("sector"); const [limit, setLimit] = useState(60);
  const rows = useMemo(() => {
    if (!data) return [];
    const nq = normalizeFa(q.trim());
    return data.rows.filter((r) => r.tr > 0 || nq).filter((r) => !sec || r.sec === sec).filter((r) => !nq || normalizeFa(r.s).includes(nq) || normalizeFa(r.n).includes(nq))
      .sort((a, b) => (((a[sort.k] as number) ?? -Infinity) - ((b[sort.k] as number) ?? -Infinity)) * sort.d);
  }, [data, q, sec, sort]);
  const N = (n: number | null, f: "n" | "p" | "c" | "x") => n == null ? "—" : f === "p" ? fmtPct(n, p) : f === "c" ? fmtCompact(n, p) : f === "x" ? fmtNum(n, p, 2) : fmtInt(n, p);
  const b = data?.breadth;
  const cells = !data ? [] : map === "sector"
    ? data.sectors.filter((s) => s.value > 0).map((s) => ({ id: s.sector, label: s.name, v: s.value, pct: s.changePct, title: `${s.name}: ${fmtCompact(s.value, p)} تومان` }))
    : data.rows.filter((r) => r.val > 0 && (!sec || r.sec === sec)).sort((a, b) => b.val - a.val).slice(0, 120).map((r) => ({ id: r.c, label: r.s, v: r.val, pct: r.cp, title: `${r.s} · ${r.n}` }));
  return (
    <>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <h1 className="page-title" style={{ flex: 1 }}>دیده‌بان بورس</h1>
        <Link className="btn" href="/market/report">گزارش پایان روز</Link><Link className="btn" href="/funds">صندوق‌ها و اوراق</Link>
      </div>
      <p className="page-sub">نمادهای بورس و فرابورس، جریان پول حقیقی و نقشه‌ی بازار. قیمت‌ها به تومان. {data && <>به‌روزرسانی: {fmtDateTime(data.at / 1000, p)}</>}</p>
      {error && <div className="panel down">{error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && b && <>
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <div className="panel stat"><div className="k">مثبت / منفی</div><div className="v"><span className="up num">{fmtInt(b.up, p)}</span> / <span className="down num">{fmtInt(b.down, p)}</span></div><div className="note">از {fmtInt(b.count, p)} نماد معامله‌شده</div></div>
          <div className="panel stat"><div className="k">صف خرید / فروش</div><div className="v"><span className="up num">{fmtInt(b.buyQueue, p)}</span> / <span className="down num">{fmtInt(b.sellQueue, p)}</span></div></div>
          <div className="panel stat"><div className="k">ارزش معاملات سهام (تومان)</div><div className="v num" style={{ textAlign: "start" }}>{fmtCompact(b.value, p)}</div></div>
          <div className="panel stat"><div className="k">ورود پول حقیقی (تومان)</div><div className={`v num ${b.netIndividual >= 0 ? "up" : "down"}`} style={{ textAlign: "start" }}>{fmtCompact(b.netIndividual, p)}</div></div>
        </div>
        {!!data.indices?.length && <IndexPanel d={data} />}
        <div className="panel" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <h2 style={{ margin: 0, flex: 1 }}>نقشه‌ی بازار <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>اندازه: ارزش معاملات · رنگ: تغییر پایانی</span></h2>
            {(["sector", "symbol"] as const).map((m) => <button key={m} className="pill" style={map === m ? { background: "var(--accent)", color: "#fff" } : undefined} onClick={() => setMap(m)}>{m === "sector" ? "صنعت" : "نماد"}</button>)}
          </div>
          <Treemap cells={cells} onPick={(c) => map === "sector" ? (setSec(c.id), setMap("symbol")) : router.push(`/symbol/${c.id}`)} />
          {sec && <p className="note">صنعت: {data.sectors.find((s) => s.sector === sec)?.name} · <button className="link" onClick={() => setSec("")} style={{ color: "var(--accent)" }}>همه‌ی صنایع</button></p>}
        </div>
        <div className="panel scroll-x" style={{ marginBottom: 16 }}>
          <h2>جریان پول صنایع</h2>
          <table className="t">
            <thead><tr><th>صنعت</th><th className="num">نماد</th><th className="num">تغییر وزنی</th><th className="num">ارزش معاملات</th><th className="num">ورود پول حقیقی</th></tr></thead>
            <tbody>{data.sectors.slice(0, 15).map((s) => (
              <tr key={s.sector} className={`click ${sec === s.sector ? "sel" : ""}`} onClick={() => setSec(sec === s.sector ? "" : s.sector)}>
                <td>{s.name}</td><td className="num">{fmtInt(s.n, p)}</td><td className={`num ${s.changePct >= 0 ? "up" : "down"}`}>{fmtPct(s.changePct, p)}</td>
                <td className="num">{fmtCompact(s.value, p)}</td><td className={`num ${s.netIndividual >= 0 ? "up" : "down"}`}>{fmtCompact(s.netIndividual, p)}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <div className="panel">
          <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <input className="inp" placeholder="جست‌وجوی نماد یا نام" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: "1 1 200px" }} />
            <select className="inp" value={sec} onChange={(e) => setSec(e.target.value)}>
              <option value="">همه‌ی صنایع</option>{data.sectors.map((s) => <option key={s.sector} value={s.sector}>{s.name}</option>)}
            </select>
          </div>
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th>نماد</th>{COLS.map((c) => <th key={c.k} className="num click" style={{ cursor: "pointer" }} onClick={() => setSort({ k: c.k, d: sort.k === c.k ? (sort.d === 1 ? -1 : 1) : -1 })}>{c.fa}{sort.k === c.k ? (sort.d === -1 ? " ▼" : " ▲") : ""}</th>)}</tr></thead>
              <tbody>{rows.slice(0, limit).map((r) => (
                <tr key={r.c} className="click" onClick={() => router.push(`/symbol/${r.c}`)}>
                  <td><Link href={`/symbol/${r.c}`} className="sym-cell" style={{ fontWeight: 700 }}><SymbolIcon symbol={`TSE_${r.c}`} name={r.s} market="stock" size={20} />{r.s}</Link>{r.q === 1 && <span className="pill up" style={{ marginInlineStart: 6 }}>صف خرید</span>}{r.q === -1 && <span className="pill down" style={{ marginInlineStart: 6 }}>صف فروش</span>}<div className="muted" style={{ fontSize: 11 }}>{r.n}</div></td>
                  {COLS.map((c) => { const v = r[c.k] as number | null; const col = (c.f === "p" || c.k === "net") && v != null ? (v >= 0 ? "up" : "down") : c.k === "bp" && v != null ? (v >= 1 ? "up" : "down") : ""; return <td key={c.k} className={`num ${col}`}>{N(v, c.f)}</td>; })}
                </tr>))}</tbody>
            </table>
          </div>
          {rows.length > limit && <button className="btn" style={{ marginTop: 12 }} onClick={() => setLimit(limit + 60)}>نمایش بیشتر ({fmtInt(rows.length - limit, p)})</button>}
          <p className="note">«قدرت خریدار حقیقی» سرانه‌ی خرید حقیقی تقسیم بر سرانه‌ی فروش حقیقی است و «ورود پول حقیقی» خالص خرید حقیقی‌ها ضرب در قیمت پایانی. این‌ها آماره‌اند، نه ادعا درباره‌ی رفتار شخص یا گروهی خاص.</p>
        </div>
      </>}
    </>
  );
}

const MAIN = ["شاخص کل", "شاخص کل (هم وزن)", "شاخص قیمت(وزنی-ارزشی)", "شاخص بازار اول", "شاخص بازار دوم", "شاخص 30 شرکت بزرگ", "شاخص50شرکت فعالتر"];
function IndexPanel({ d }: { d: D }) {
  const p = usePrefs(); const [all, setAll] = useState(false);
  const main = MAIN.map((n) => d.indices.find((i) => i.name === n)).filter((x): x is Idx => !!x);
  const sectorIdx = d.indices.filter((i) => !i.name.startsWith("شاخص")).sort((a, b) => b.changePct - a.changePct);
  const total = main[0];
  return (
    <div className="grid g2" style={{ marginBottom: 16 }}>
      <div className="panel">
        <h2>شاخص کل {total && <span className={`num ${total.changePct >= 0 ? "up" : "down"}`} style={{ fontSize: 14 }}>{fmtInt(Math.round(total.value), p)} ({fmtPct(total.changePct, p)})</span>}</h2>
        {d.overall.length > 1 ? <MiniChart points={d.overall} interval={60} /> : <div className="muted">روند امروز در دسترس نیست.</div>}
        <table className="t" style={{ marginTop: 10 }}><tbody>{main.slice(1).map((i) => (
          <tr key={i.insCode}><td>{i.name}</td><td className="num">{fmtInt(Math.round(i.value), p)}</td><td className={`num ${i.changePct >= 0 ? "up" : "down"}`}>{fmtPct(i.changePct, p)}</td></tr>))}</tbody></table>
      </div>
      <div className="panel">
        <h2>شاخص صنایع</h2>
        <table className="t"><tbody>{(all ? sectorIdx : [...sectorIdx.slice(0, 6), ...sectorIdx.slice(-6)]).map((i) => (
          <tr key={i.insCode}><td>{i.name}</td><td className="num">{fmtInt(Math.round(i.value), p)}</td><td className={`num ${i.changePct >= 0 ? "up" : "down"}`}>{fmtPct(i.changePct, p)}</td></tr>))}</tbody></table>
        {sectorIdx.length > 12 && <button className="btn" style={{ marginTop: 8 }} onClick={() => setAll(!all)}>{all ? "فقط بیشترین و کمترین" : `همه‌ی ${fmtInt(sectorIdx.length, p)} صنعت`}</button>}
      </div>
    </div>
  );
}
