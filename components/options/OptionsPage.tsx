"use client";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Payoff from "./Payoff";
import Smile from "./Smile";
import Surface from "./Surface";
import { volSurface } from "@/lib/options/surface";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtInt, fmtPct, fmtCompact, fmtDateTime, digits } from "@/lib/fmt";
import { bs, binomial, impliedVol, analyze, probProfit, coveredCall, shortMargin, type Leg } from "@/lib/options/bs";

type Opt = { c: string; s: string; type: "call" | "put"; k: number; exp: string; days: number; last: number; close: number; yest: number; vol: number; val: number; bid: number; ask: number; bidQ: number; askQ: number };
type D = { at: number; unders: { u: string; price: number | null; code: string | null; value: number; n: number }[]; spot: { price: number; last: number; code: string } | null; rows: Opt[] };
type SLeg = Leg & { id: string; label: string };
type Saved = { id: string; name: string; underlying: string; expiry: string; rate: number; legs: SLeg[] };

const PRESETS: { id: string; fa: string; build: (S: number, calls: Opt[], puts: Opt[]) => SLeg[] }[] = [
  { id: "cc", fa: "کاورد کال", build: (S, c) => { const k = nearest(c, S * 1.05); return k ? [stock(S, 1), leg(k, -1)] : []; } },
  { id: "pp", fa: "پوت حمایتی", build: (S, _c, p) => { const k = nearest(p, S * 0.95); return k ? [stock(S, 1), leg(k, 1)] : []; } },
  { id: "bcs", fa: "اسپرد صعودی کال", build: (S, c) => { const a = nearest(c, S), b = nearest(c.filter((x) => a && x.k > a.k), S * 1.1); return a && b ? [leg(a, 1), leg(b, -1)] : []; } },
  { id: "bps", fa: "اسپرد نزولی پوت", build: (S, _c, p) => { const a = nearest(p, S), b = nearest(p.filter((x) => a && x.k < a.k), S * 0.9); return a && b ? [leg(a, 1), leg(b, -1)] : []; } },
  { id: "str", fa: "استرادل خرید", build: (S, c, p) => { const a = nearest(c, S); const b = a && p.find((x) => x.k === a.k); return a && b ? [leg(a, 1), leg(b, 1)] : []; } },
  { id: "stg", fa: "استرنگل خرید", build: (S, c, p) => { const a = nearest(c, S * 1.08), b = nearest(p, S * 0.92); return a && b ? [leg(a, 1), leg(b, 1)] : []; } },
  { id: "col", fa: "کالر", build: (S, c, p) => { const a = nearest(c, S * 1.08), b = nearest(p, S * 0.92); return a && b ? [stock(S, 1), leg(a, -1), leg(b, 1)] : []; } },
  { id: "bfly", fa: "پروانه‌ای کال", build: (S, c) => { const m = nearest(c, S); if (!m) return []; const lo = nearest(c.filter((x) => x.k < m.k), S * 0.92), hi = nearest(c.filter((x) => x.k > m.k), S * 1.08); return lo && hi ? [leg(lo, 1), { ...leg(m, -1), qty: 2 }, leg(hi, 1)] : []; } },
];
function nearest(list: Opt[], x: number) { return list.reduce<Opt | null>((b, o) => (!b || Math.abs(o.k - x) < Math.abs(b.k - x) ? o : b), null); }
const px = (o: Opt, side: 1 | -1) => (side === 1 ? o.ask || o.close || o.last : o.bid || o.close || o.last);
function leg(o: Opt, side: 1 | -1): SLeg { return { id: o.c + side, label: o.s, type: o.type, side, qty: 1, strike: o.k, premium: px(o, side) }; }
function stock(S: number, side: 1 | -1): SLeg { return { id: "stock" + side, label: "سهم پایه", type: "stock", side, qty: 1, strike: 0, premium: S }; }

export default function OptionsPage() {
  const p = usePrefs();
  const [u, setU] = useState(""); const [exp, setExp] = useState(""); const [rate, setRate] = useState(30); const [legs, setLegs] = useState<SLeg[]>([]);
  const list = useJson<D>("/api/tse/options", 60_000);
  const saved = useJson<Saved[]>("/api/options/strategies");
  const pending = useRef<SLeg[] | null>(null);
  const [pick, setPick] = useState<string | null>(null); const [mg, setMg] = useState({ a: 20, b: 10, c: 10 });
  const [saveName, setSaveName] = useState(""); const [saveMsg, setSaveMsg] = useState<string | null>(null);
  useEffect(() => { if (!u && list.data?.unders[0]) setU(list.data.unders[0].u); }, [list.data, u]);
  const { data, error } = useJson<D>(u ? `/api/tse/options?u=${encodeURIComponent(u)}` : null, 30_000);
  const S = data?.spot?.price ?? 0; const r = rate / 100;
  const exps = useMemo(() => [...new Set((data?.rows ?? []).map((o) => o.exp))].sort(), [data]);
  const expKey = exps.join(",");
  // every expiry of this underlying at once: strike × expiry implied volatility
  const surface = useMemo(() => volSurface(data?.rows ?? [], S, r), [data, S, r]);
  useEffect(() => { if (exps.length && !exps.includes(exp) && !pending.current) setExp(exps[0]); }, [expKey, exp]); // eslint-disable-line react-hooks/exhaustive-deps
  // a loaded strategy sets underlying and expiry first; its legs are applied once they settle
  useEffect(() => {
    setPick(null);
    if (!pending.current) { setLegs([]); return; }
    if (exps.includes(exp)) { setLegs(pending.current); pending.current = null; }
  }, [u, exp, expKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = (data?.rows ?? []).filter((o) => o.exp === exp);
  const days = rows[0]?.days ?? 0; const T = Math.max(days, 0.5) / 365;
  const enrich = (o: Opt) => {
    const price = o.vol > 0 ? o.close : o.bid && o.ask ? (o.bid + o.ask) / 2 : 0;
    const iv = price && S ? impliedVol(price, { S, K: o.k, T, r, kind: o.type }) : null;
    const g = iv ? bs({ S, K: o.k, T, r, sigma: iv, kind: o.type }) : null;
    return { ...o, price, iv, g, thin: o.vol === 0 && !(o.bid && o.ask) };
  };
  const calls = rows.filter((o) => o.type === "call").map(enrich); const puts = rows.filter((o) => o.type === "put").map(enrich);
  const strikes = [...new Set(rows.map((o) => o.k))].sort((a, b) => a - b);
  const ivs = [...calls, ...puts].filter((o) => o.iv && !o.thin).map((o) => o.iv!).sort((a, b) => a - b);
  const sigma = ivs.length ? ivs[Math.floor(ivs.length / 2)] : 0.4;
  const N = (n: number, d?: number) => d == null ? fmtInt(n, p) : fmtNum(n, p, d); const P = (n: number | null | undefined) => (n == null ? "—" : fmtNum(n * 100, p, 1) + "٪");
  const add = (o: Opt, side: 1 | -1) => setLegs((ls) => ls.some((l) => l.id === o.c + side) ? ls : [...ls, leg(o, side)]);
  const an = legs.length && S ? analyze(legs, S) : null;
  const pop = legs.length && S ? probProfit(legs, S, T, r, sigma) : null;
  const net = legs.reduce((s, l) => s - l.side * l.qty * l.premium, 0);
  const shortLegs = legs.filter((l) => l.side === -1 && l.type !== "stock");
  const margin = S ? shortLegs.reduce((m, l) => m + shortMargin(l.type as "call" | "put", S, l.strike, mg.a / 100, mg.b / 100, mg.c) * l.qty, 0) : 0;
  const sel = [...calls, ...puts].find((o) => o.c === pick) ?? calls.reduce<ReturnType<typeof enrich> | null>((b, o) => (!b || Math.abs(o.k - S) < Math.abs(b.k - S) ? o : b), null);
  const selIn = sel && S ? { S, K: sel.k, T, r, sigma: sel.iv && !sel.thin ? sel.iv : sigma, kind: sel.type } : null;
  async function save() {
    setSaveMsg(null);
    const res = await fetch("/api/options/strategies", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: saveName || `${u} ${exp}`, underlying: u, expiry: exp, rate, legs }) });
    const j = await res.json(); setSaveMsg(res.ok ? "ذخیره شد" : j.error); if (res.ok) { setSaveName(""); saved.reload(); }
  }
  function load(x: Saved) { pending.current = x.legs; setRate(x.rate); if (x.underlying === u && x.expiry === exp) { setLegs(x.legs); pending.current = null; } else { setU(x.underlying); setExp(x.expiry); } }
  const cc = calls.filter((o) => o.bid > 0 && S).map((o) => ({ o, ...coveredCall(S, o.k, o.bid, o.days) })).sort((a, b) => b.annualized - a.annualized);
  // call cells mirror put cells around the strike column
  const cell = (o: ReturnType<typeof enrich> | undefined, side: "call" | "put") => {
    if (!o) return <td colSpan={5} />;
    const tds = [<td key="b" className="num up click" title="خرید (با قیمت فروشنده)" onClick={() => add(o, 1)}>{o.ask ? N(o.ask) : "—"}</td>,
        <td key="s" className="num down click" title="فروش (با قیمت خریدار)" onClick={() => add(o, -1)}>{o.bid ? N(o.bid) : "—"}</td>,
        <td key="p" className={`num click ${o.thin ? "muted" : ""}`} title="محاسبه‌ی قیمت نظری" style={pick === o.c ? { outline: "1px solid var(--accent)" } : undefined} onClick={() => setPick(o.c)}>{o.price ? N(o.price) : "—"}</td>,
        <td key="v" className="num">{o.vol ? fmtCompact(o.vol, p) : "—"}</td>,
        <td key="i" className={`num ${o.thin ? "muted" : ""}`} title={o.g ? `دلتا ${o.g.delta.toFixed(2)} · گاما ${o.g.gamma.toExponential(1)} · تتا ${o.g.theta.toFixed(1)} · وگا ${o.g.vega.toFixed(1)}` : ""}>{P(o.iv)}{o.g && <div className="muted" style={{ fontSize: 10 }}>Δ {o.g.delta.toFixed(2)}</div>}</td>,
    ];
    return <>{side === "call" ? tds.reverse() : tds}</>;
  };
  return (
    <>
      <h1 className="page-title">اختیار معامله</h1>
      <p className="page-sub">زنجیره‌ی آپشن، نوسان ضمنی و یونانی‌ها با مدل بلک‌شولز، استراتژی‌ساز و بازده کاورد کال. قیمت‌ها به تومان برای هر سهم (هر قرارداد ۱۰۰۰ سهم). {data && <>به‌روزرسانی: {fmtDateTime(data.at / 1000, p)}</>}</p>
      {(error || list.error) && <div className="panel down">{error || list.error}</div>}
      <div className="panel" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
        <label>دارایی پایه <Select className="inp" value={u} onChange={(e) => setU(e.target.value)}>{list.data?.unders.map((x) => <option key={x.u} value={x.u}>{x.u} ({fmtInt(x.n, p)} قرارداد)</option>)}</Select></label>
        <label>سررسید <Select className="inp" value={exp} onChange={(e) => setExp(e.target.value)}>{exps.map((e) => <option key={e} value={e}>{p.digits === "fa" ? e.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]) : e}</option>)}</Select></label>
        <label>نرخ بدون ریسک <input className="inp num" type="number" min={0} max={100} value={rate} onChange={(e) => setRate(Math.max(0, Math.min(100, +e.target.value || 0)))} style={{ width: 70 }} />٪</label>
        {data?.spot && <span>قیمت پایه: <b className="num">{N(S)}</b> {data.spot.code && <Link href={`/symbol/${data.spot.code}`} style={{ color: "var(--accent)", fontSize: 12 }}>تابلو</Link>}</span>}
        <span className="muted">{fmtInt(days, p)} روز تا سررسید · میانه‌ی نوسان ضمنی {P(sigma)}</span>
      </div>
      {data && !S && <div className="panel down" style={{ marginBottom: 16 }}>قیمت دارایی پایه پیدا نشد؛ نوسان ضمنی حساب نمی‌شود.</div>}
      <div className="panel scroll-x" style={{ marginBottom: 16 }}>
        <h2>زنجیره</h2>
        <table className="t chain">
          <thead>
            <tr><th colSpan={5} style={{ textAlign: "center" }}>اختیار خرید (کال)</th><th /><th colSpan={5} style={{ textAlign: "center" }}>اختیار فروش (پوت)</th></tr>
            <tr>{["IV", "حجم", "قیمت", "فروش", "خرید"].map((h) => <th key={"c" + h} className="num">{h}</th>)}<th className="num">قیمت اعمال</th>{["خرید", "فروش", "قیمت", "حجم", "IV"].map((h) => <th key={"p" + h} className="num">{h}</th>)}</tr>
          </thead>
          <tbody>{strikes.map((k) => (
            <tr key={k} style={S && Math.abs(k - S) === Math.min(...strikes.map((x) => Math.abs(x - S))) ? { outline: "1px solid var(--accent)" } : undefined}>
              {cell(calls.find((o) => o.k === k), "call")}
              <td className="num" style={{ fontWeight: 700, background: k < S ? "rgba(8,153,129,.08)" : "rgba(242,54,69,.06)" }}>{N(k)}</td>
              {cell(puts.find((o) => o.k === k), "put")}
            </tr>))}</tbody>
        </table>
        <p className="note">روی «خرید» یا «فروش» بزنید تا آن قرارداد به استراتژی اضافه شود؛ روی «قیمت» بزنید تا قیمت نظری‌اش پایین صفحه حساب شود. قراردادهای بی‌معامله و بدون عرضه و تقاضا کم‌رنگ‌اند و نوسان ضمنی‌شان قابل اتکا نیست. یونانی‌ها با نگه‌داشتن موس روی ستون IV دیده می‌شوند.</p>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", marginBottom: 16 }}>
        <div className="panel">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
            <h2 style={{ margin: 0, flex: "1 0 auto" }}>استراتژی‌ساز</h2>
            {PRESETS.map((s) => <button key={s.id} className="pill" onClick={() => setLegs(s.build(S, calls, puts))} disabled={!S}>{s.fa}</button>)}
          </div>
          {an ? <Payoff legs={legs} spot={S} T={T} r={r} sigma={sigma} fmt={(n) => fmtCompact(n, p)} /> : <div className="muted" style={{ padding: 40, textAlign: "center" }}>یک استراتژی آماده انتخاب کنید یا از زنجیره قرارداد اضافه کنید.</div>}
          {an && <p className="note">خط پر: سود و زیان در سررسید به ازای هر سهم. خط‌چین: ارزش امروز با نوسان {P(sigma)}.</p>}
        </div>
        <div className="panel">
          <h2>پایه‌ها</h2>
          {legs.map((l, i) => (
            <div key={l.id} style={{ display: "flex", gap: 6, alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
              <span className={l.side === 1 ? "up" : "down"} style={{ width: 36 }}>{l.side === 1 ? "خرید" : "فروش"}</span>
              <input className="inp num" type="number" min={1} max={100} value={l.qty} style={{ width: 52, padding: 4 }} onChange={(e) => setLegs(legs.map((x, j) => j === i ? { ...x, qty: Math.max(1, Math.min(100, Math.floor(+e.target.value) || 1)) } : x))} />
              <span style={{ flex: 1 }}>{l.label}{l.type !== "stock" && <span className="muted"> · {N(l.strike)}</span>}</span>
              <span className="num">{N(l.premium)}</span>
              <button aria-label="حذف" onClick={() => setLegs(legs.filter((_, j) => j !== i))} className="muted"><Icon n="close" size={13} /></button>
            </div>))}
          {an && <div style={{ display: "grid", gap: 6, marginTop: 12, fontSize: 13 }}>
            <div>{net >= 0 ? "دریافتی" : "پرداختی"} اولیه: <b className="num">{N(Math.abs(net))}</b></div>
            <div>بیشینه‌ی سود: <b className="up num">{an.maxProfit === Infinity ? "نامحدود" : N(an.maxProfit)}</b></div>
            <div>بیشینه‌ی زیان: <b className="down num">{an.maxLoss === -Infinity ? "نامحدود" : N(an.maxLoss)}</b></div>
            <div>سربه‌سر: <b className="num">{an.breakevens.length ? an.breakevens.map((b) => N(b)).join("، ") : "—"}</b></div>
            <div>احتمال سود در سررسید: <b className="num">{pop == null ? "—" : fmtNum(pop * 100, p, 0) + "٪"}</b></div>
            {shortLegs.length > 0 && <div>وجه تضمین تقریبی فروش: <b className="num">{fmtCompact(margin * 1000, p)}</b> تومان <span className="muted" style={{ fontSize: 11 }}>(برای کل قراردادها)</span></div>}
            <div className="muted" style={{ fontSize: 11 }}>همه‌ی اعداد به ازای هر سهم‌اند؛ برای هر قرارداد ×۱۰۰۰. کارمزد حساب نشده است. احتمال با فرض توزیع لگ‌نرمال و نوسان {P(sigma)} است، نه پیش‌بینی.</div>
          </div>}
          {legs.length > 0 && <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
            <input className="inp" placeholder="نام استراتژی" maxLength={60} value={saveName} onChange={(e) => setSaveName(e.target.value)} style={{ flex: 1 }} />
            <button className="btn" onClick={save}>ذخیره</button></div>}
          {saveMsg && <div className="note">{saveMsg}</div>}
          {!!saved.data?.length && <><h2 style={{ marginTop: 14 }}>ذخیره‌شده‌ها</h2>{saved.data.map((x) => (
            <div key={x.id} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
              <button className="btn" style={{ flex: 1, textAlign: "start", fontWeight: 400 }} onClick={() => load(x)}>{x.name} <span className="muted" style={{ fontSize: 11 }}>{x.underlying} · {digits(x.expiry, p)}</span></button>
              <button className="muted" aria-label="حذف" onClick={async () => { await fetch(`/api/options/strategies?id=${x.id}`, { method: "DELETE" }); saved.reload(); }}><Icon n="close" size={13} /></button>
            </div>))}</>}
        </div>
      </div>
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <h2>لبخند نوسان ({digits(exp, p)})</h2>
          <Smile calls={calls.filter((o) => o.iv && !o.thin).map((o) => ({ k: o.k, iv: o.iv! }))} puts={puts.filter((o) => o.iv && !o.thin).map((o) => ({ k: o.k, iv: o.iv! }))} spot={S} fmt={(n) => fmtCompact(n, p)} />
          <p className="note">نوسان ضمنی هر قیمت اعمال: سبز کال، قرمز پوت. خط‌چین قیمت فعلی پایه است.</p>
        </div>
        <div className="panel">
          <h2>قیمت نظری {sel && <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>{sel.s} · {N(sel.k)}</span>}</h2>
          {!selIn ? <div className="muted">قراردادی انتخاب نشده.</div> : (() => {
            const b = bs(selIn);
            return <table className="t"><tbody>
              <tr><td>قیمت بازار</td><td className="num">{sel!.price ? N(sel!.price) : "—"}</td></tr>
              <tr><td>بلک‌شولز (اروپایی)</td><td className="num">{N(b.price, 1)}</td></tr>
              <tr><td>دوجمله‌ای ۲۰۰ گام (اروپایی)</td><td className="num">{N(binomial(selIn, 200), 1)}</td></tr>
              <tr><td>دوجمله‌ای ۲۰۰ گام (آمریکایی، برای مقایسه)</td><td className="num">{N(binomial(selIn, 200, true), 1)}</td></tr>
              <tr><td>دلتا · گاما</td><td className="num">{b.delta.toFixed(3)} · {b.gamma.toExponential(2)}</td></tr>
              <tr><td>تتا (روزانه) · وگا (هر ۱٪)</td><td className="num">{N(b.theta, 2)} · {N(b.vega, 2)}</td></tr>
              <tr><td>وجه تضمین فروش هر سهم</td><td className="num">{N(shortMargin(selIn.kind, S, selIn.K, mg.a / 100, mg.b / 100, mg.c))}</td></tr>
            </tbody></table>;
          })()}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, fontSize: 12 }}>
            {(["a", "b", "c"] as const).map((k) => <label key={k}>{k === "a" ? "ضریب A ٪" : k === "b" ? "ضریب B ٪" : "گرد کردن C (تومان/سهم)"} <input className="inp num" type="number" min={0} max={k === "c" ? 10000 : 100} value={mg[k]} onChange={(e) => setMg({ ...mg, [k]: Math.max(0, +e.target.value || 0) })} style={{ width: 64, padding: 4 }} /></label>)}
          </div>
          <p className="note">نوسان: ضمنی همان قرارداد، یا میانه‌ی زنجیره اگر قرارداد کم‌معامله است. وجه تضمین به شکل فرمول بورس: بیشینه‌ی (A × قیمت پایه − مقدار خارج از پول) و (B × قیمت اعمال)، گرد شده به بالا. ضرایب را بورس برای هر نماد اعلام می‌کند؛ پیش از معامله با کارگزار چک کنید.</p>
        </div>
      </div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <h2>سطح نوسان ضمنی <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>{u} · همه‌ی سررسیدها</span></h2>
        <Surface s={surface} spot={S} exp={exp} onPick={setExp} num={(n) => N(n)} pct={(n) => fmtNum(n * 100, p, 1) + "٪"} date={(x) => digits(x, p)} />
        <p className="note">هر خانه نوسان ضمنی بلک‌شولز قرارداد خارج از پول همان قیمت اعمال است (پوت زیر قیمت پایه، کال بالای آن) و اگر آن قرارداد قیمت نداشته باشد، قرارداد طرف دیگر. قیمت، پایانی امروز است و برای قراردادِ بدون معامله میانه‌ی بهترین خرید و فروش. نرخ بدون ریسک همان عددی است که بالای صفحه گذاشته‌اید. «نوسان سر به سر» و «شیب» روی خط میان دو قیمت اعمالِ کناری خوانده می‌شوند: شیب اختلاف نوسان در ده درصد زیر و ده درصد بالای قیمت پایه است و اگر قیمت‌های اعمال آن دو طرف خیلی دور از هم باشند حساب نمی‌شود. خانه‌ی خالی یعنی قرارداد قیمت ندارد یا قیمتش با هیچ نوسانی سازگار نیست. روی هر خانه بزنید تا زنجیره‌ی آن سررسید بیاید.</p>
      </div>
      <div className="panel scroll-x">
        <h2>بازده کاورد کال ({exp})</h2>
        {cc.length === 0 ? <div className="muted">کالی با تقاضای فعال نیست.</div> : <table className="t">
          <thead><tr><th>قرارداد</th><th className="num">قیمت اعمال</th><th className="num">قیمت خریدار</th><th className="num">قیمت تمام‌شده</th><th className="num">بازده ثابت</th><th className="num">ساده‌ی سالانه</th><th className="num">در صورت اعمال</th><th className="num">پوشش ریزش</th></tr></thead>
          <tbody>{cc.slice(0, 15).map(({ o, cost, staticReturn, ifCalledReturn, annualized, downsideProtection }) => (
            <tr key={o.c}><td>{o.s}</td><td className="num">{N(o.k)}</td><td className="num">{N(o.bid)}</td><td className="num">{N(cost)}</td>
              <td className={`num ${staticReturn >= 0 ? "up" : "down"}`}>{fmtPct(staticReturn, p)}</td><td className="num">{fmtPct(annualized, p)}</td><td className={`num ${ifCalledReturn >= 0 ? "up" : "down"}`}>{fmtPct(ifCalledReturn, p)}</td><td className="num">{fmtNum(downsideProtection, p, 1)}٪</td></tr>))}</tbody>
        </table>}
        <p className="note">فرض: خرید سهم پایه به قیمت فعلی و فروش کال به بهترین قیمت خریدار، نگه‌داری تا سررسید. «بازده ثابت» اگر قیمت پایه تا سررسید تغییر نکند؛ «ساده‌ی سالانه» همان ضرب در ۳۶۵ تقسیم بر روزهای باقی‌مانده؛ «در صورت اعمال» اگر قیمت به قیمت اعمال یا بالاتر برسد. هیچ‌کدام تضمین نیست.</p>
      </div>
    </>
  );
}
