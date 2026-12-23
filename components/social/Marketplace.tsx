"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum } from "@/lib/fmt";
import type { ListingRow } from "@/lib/server/listings";
import type { Candle, Timeframe } from "@/lib/market/types";
import type { RunResult } from "@/lib/script/lang";
import { Preview } from "@/components/script/ScriptStudio";
import BacktestPanel from "@/components/script/BacktestPanel";
import RichText from "./RichText";
import { Comments, ReportBtn, Verified, ago } from "./IdeaParts";

type Inst = { symbol: string; nameFa: string; quote: string; market: string; timeframes?: Timeframe[] };
const MODE_FA = { open: "کد باز", protected: "فقط اجرا" };

export function MarketList({ loggedIn }: { loggedIn: boolean }) {
  const p = usePrefs(); const [sort, setSort] = useState("popular"); const [kind, setKind] = useState(""); const [q, setQ] = useState("");
  const [items, setItems] = useState<ListingRow[] | null>(null);
  useEffect(() => { const t = setTimeout(() => fetch(`/api/listings?sort=${sort}&kind=${kind}&q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setItems), 200); return () => clearTimeout(t); }, [sort, kind, q]);
  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <h1 className="page-title">بازارچه‌ی اسکریپت</h1>
          <p className="page-sub" style={{ marginBottom: 0 }}>اندیکاتورها و استراتژی‌هایی که کاربران با نماگراسکریپت نوشته‌اند. «کد باز» را می‌توانید ببینید و کپی کنید؛ «فقط اجرا» روی سرور اجرا می‌شود و کدش نمایش داده نمی‌شود. نتیجه‌ی گذشته تضمین آینده نیست.</p>
        </div>
        {loggedIn && <Link className="btn primary-b" href="/script">نوشتن و انتشار اسکریپت</Link>}
      </div>
      <div className="tabs-row">
        {[["popular", "محبوب"], ["new", "تازه"]].map(([k, fa]) => <button key={k} className={`tab ${sort === k ? "on" : ""}`} onClick={() => setSort(k)}>{fa}</button>)}
        {[["", "همه"], ["strategy", "استراتژی"], ["indicator", "اندیکاتور"]].map(([k, fa]) => <button key={k || "all"} className={`tab ${kind === k ? "on" : ""}`} onClick={() => setKind(k)}>{fa}</button>)}
        <span className="grow" /><input className="inp" style={{ height: 32 }} placeholder="جستجو" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!items ? <p className="muted">در حال بارگذاری…</p> : items.length ? (
        <div className="ideas-grid">{items.map((l) => (
          <Link key={l.id} href={`/market-scripts/${l.id}`} className="idea-card"><div className="idea-body">
            <div className="idea-meta"><span className="chip">{l.is_strategy ? "استراتژی" : "اندیکاتور"}</span><span className="chip">{MODE_FA[l.mode]}</span>{l.price_toman > 0 && <span className="chip">{fmtNum(l.price_toman, p, 0)} تومان</span>}</div>
            <h3>{l.name}</h3><p className="muted" style={{ margin: 0, fontSize: 13, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{l.description}</p>
            <div className="idea-foot"><span>{l.author.name}{l.author.verified && <Verified />}</span><span className="grow" /><span className="muted">⬇ {fmtNum(l.installs, p, 0)}</span><span className="muted"><Icon n="heart" size={13} /> {fmtNum(l.likes, p, 0)}</span></div>
          </div></Link>
        ))}</div>
      ) : <div className="panel muted">اسکریپتی پیدا نشد.</div>}
    </>
  );
}

type Detail = ListingRow & { mine: boolean; access: boolean; liked: boolean; code: string | null; hidden: boolean; paidEnabled: boolean };
export function ListingPage({ id, loggedIn, instruments }: { id: number; loggedIn: boolean; instruments: Inst[] }) {
  const p = usePrefs(); const router = useRouter(); const d = useJson<Detail>(`/api/listings/${id}`);
  const [symbol, setSymbol] = useState("BTCUSDT"); const [tf, setTf] = useState<Timeframe>("1D");
  const [prev, setPrev] = useState<{ candles: Candle[]; result: RunResult } | null>(null); const [err, setErr] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null);
  const [liked, setLiked] = useState<boolean | null>(null);
  useEffect(() => {
    setPrev(null); setErr(null);
    fetch(`/api/listings/${id}/run?symbol=${symbol}&tf=${tf}`).then(async (r) => { const j = await r.json(); if (!r.ok) setErr(j.error); else setPrev({ candles: j.candles, result: { plots: j.plots, hlines: j.hlines, signals: j.signals, alerts: [], inputs: j.inputs, steps: 0 } }); });
  }, [id, symbol, tf]);
  if (d.error) return <div className="panel">اسکریپت پیدا نشد.</div>;
  const l = d.data; if (!l) return <p className="muted">در حال بارگذاری…</p>;
  const inst = instruments.find((i) => i.symbol === symbol) ?? instruments[0];
  const install = async () => {
    if (!loggedIn) { location.href = `/login?next=/market-scripts/${id}`; return; }
    const r = await fetch(`/api/listings/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: "install" }) }); const j = await r.json();
    if (!r.ok) setMsg(j.error); else if (j.scriptId) { setMsg("یک نسخه به «اسکریپت‌های من» اضافه شد"); } else { setMsg("نصب شد؛ در معامله‌ی کاغذی و بک‌تست همین صفحه قابل استفاده است"); d.reload(); }
  };
  return (
    <>
      {l.hidden && <div className="warn-box">این اسکریپت از بازارچه برداشته شده است.</div>}
      <div className="idea-meta" style={{ marginBottom: 8 }}><span className="chip">{l.is_strategy ? "استراتژی" : "اندیکاتور"}</span><span className="chip">{MODE_FA[l.mode]}</span><span className="muted">نسخه‌ی {fmtNum(l.version, p, 0)} · به‌روزرسانی {ago(l.updated_at)}</span></div>
      <h1 className="page-title">{l.name}</h1>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 18, fontSize: 14 }}>
        {l.author.handle ? <Link href={`/u/${l.author.handle}`}><b>{l.author.name}</b></Link> : <b>{l.author.name}</b>}{l.author.verified && <Verified />}
        <span className="muted">⬇ {fmtNum(l.installs, p, 0)} نصب</span><span className="grow" />
        <button className={`btn ${(liked ?? l.liked) ? "primary-b" : ""}`} disabled={!loggedIn} onClick={async () => { const r = await fetch(`/api/listings/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: "like" }) }); setLiked((await r.json()).liked); }}><Icon n="heart" size={15} /> پسند</button>
        {!l.mine && <button className="btn primary-b" onClick={install}>{l.mode === "open" ? "کپی در اسکریپت‌های من" : l.access && loggedIn ? <>نصب‌شده <Icon n="check" size={14} /></> : l.price_toman > 0 ? `خرید (${fmtNum(l.price_toman, p, 0)} تومان)` : "نصب"}</button>}
        {l.mine && <button className="btn" onClick={async () => { if (await askYes("از بازارچه برداشته شود؟")) { await fetch(`/api/listings/${id}`, { method: "DELETE" }); router.push("/market-scripts"); } }}>برداشتن از بازارچه</button>}
        {loggedIn && !l.mine && <span className="cmt-acts"><ReportBtn kind="listing" refId={String(id)} /></span>}
      </div>
      {msg && <div className="warn-box">{msg} {msg.includes("اسکریپت‌های من") && <Link href="/script">باز کردن ویرایشگر</Link>}</div>}
      <div className="studio">
        <div className="panel">
          <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            <Select className="inp" value={symbol} onChange={(e) => setSymbol(e.target.value)}>{instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa}</option>)}</Select>
            {(inst.timeframes ?? (["1h", "4h", "1D", "1W"] as Timeframe[])).map((t) => <button key={t} className="pill" style={t === tf ? { background: "var(--accent)", color: "#fff" } : undefined} onClick={() => setTf(t)}>{t}</button>)}
          </div>
          {err ? <div className="down">{err}</div> : <Preview candles={prev?.candles ?? null} result={prev?.result ?? null} tf={tf} />}
        </div>
        <div className="panel"><h3>توضیح</h3><RichText text={l.description} />
          {l.code != null ? <><h3 style={{ marginTop: 18 }}>کد</h3><pre className="ltr code-block">{l.code}</pre></> : <p className="note">کد این اسکریپت محافظت‌شده است و فقط روی سرور اجرا می‌شود.</p>}
        </div>
      </div>
      {l.is_strategy && (l.access || l.mine) && prev && (
        <div style={{ marginTop: 16 }}>
          <BacktestPanel code="" listingId={id} symbol={inst.symbol} market={inst.market === "stock" ? "tse" : inst.quote === "IRT" ? "irt" : "crypto"} tf={tf} inputs={prev.result.inputs} overrides={{}} isStrategy loggedIn={loggedIn} instruments={instruments} />
        </div>
      )}
      <div style={{ marginTop: 16 }}><Comments kind="listing" refId={String(id)} loggedIn={loggedIn} /></div>
    </>
  );
}

export function PublishListing({ scriptId }: { scriptId: string }) {
  const router = useRouter(); const s = useJson<{ name: string; code: string }>(`/api/scripts/${scriptId}`);
  const [f, setF] = useState<{ name: string; description: string; mode: "open" | "protected" } | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (s.data && !f) setF({ name: s.data.name, description: "", mode: "open" }); }, [s.data, f]);
  if (s.error) return <div className="panel">اسکریپت پیدا نشد.</div>;
  if (!f) return <p className="muted">در حال بارگذاری…</p>;
  return (
    <>
      <h1 className="page-title">انتشار در بازارچه</h1>
      <p className="page-sub">یک نسخه‌ی ثابت از اسکریپت منتشر می‌شود؛ ویرایش‌های بعدی شما تا وقتی «انتشار نسخه‌ی تازه» نزنید به بازارچه نمی‌رود.</p>
      <div className="panel" style={{ maxWidth: 720 }}>
        <label className="field"><span>نام</span><input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field"><span>توضیح (چه می‌کند، پارامترها، محدودیت‌ها)</span><textarea rows={8} maxLength={4000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
          {(["open", "protected"] as const).map((m) => <button key={m} className={`seg neutral ${f.mode === m ? "on" : ""}`} onClick={() => setF({ ...f, mode: m })}>{m === "open" ? "کد باز (قابل کپی)" : "فقط اجرا (کد پنهان)"}</button>)}
        </div>
        <p className="note">فروش اسکریپت (پولی) پس از راه‌اندازی تسویه با فروشندگان فعال می‌شود. ادعای سود تضمینی و تبلیغ کانال در توضیح مجاز نیست.</p>
        <button className="btn primary-b" disabled={f.name.trim().length < 3 || f.description.trim().length < 30} onClick={async () => { const r = await fetch("/api/listings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scriptId, ...f }) }); const j = await r.json(); if (!r.ok) setErr(j.error); else router.push(`/market-scripts/${j.id}`); }}>انتشار</button>
        {err && <div className="down" style={{ marginTop: 8 }}>{err}</div>}
      </div>
    </>
  );
}
