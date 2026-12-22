"use client";
// Full-width search (Ctrl+K or /): tabs for symbols, ideas, scripts and people; market chips for symbols.
// The overlay is rendered into <body>: the header's backdrop-filter would otherwise trap its position: fixed.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import SymbolIcon from "@/components/SymbolIcon";

type Hit = { key: string; title: string; sub: string; badge?: string; source?: string; href: string; symbol?: string; market?: string; extra?: string };
const TABS = [{ id: "symbols", fa: "نمادها" }, { id: "ideas", fa: "تحلیل‌ها" }, { id: "scripts", fa: "اسکریپت‌ها" }, { id: "people", fa: "افراد" }] as const;
const MARKETS = [{ id: "all", fa: "همه" }, { id: "stock", fa: "بورس" }, { id: "crypto", fa: "رمزارز" }, { id: "gold", fa: "طلا، سکه و فلزات" }, { id: "fx", fa: "ارز" }] as const;
const Glass = () => <svg width="20" height="20" viewBox="0 0 18 18" aria-hidden><path fill="currentColor" d="M12.3 11.3a6 6 0 1 0-1 1l4 4 1-1-4-4ZM7.5 12a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z" /></svg>;

export default function SearchOverlay() {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(""); const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("symbols");
  const [market, setMarket] = useState("all"); const [items, setItems] = useState<Hit[] | null>(null); const [act, setAct] = useState(0);
  const inp = useRef<HTMLInputElement>(null); const router = useRouter(); const path = usePathname();
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !(e.target as HTMLElement).closest("input,textarea,[contenteditable]"))) { e.preventDefault(); setOpen(true); }
      else if (e.key === "Escape") setOpen(false);
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  useEffect(() => { if (open) { setTimeout(() => inp.current?.focus(), 0); document.body.style.overflow = "hidden"; } else document.body.style.overflow = ""; return () => { document.body.style.overflow = ""; }; }, [open]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    const t = setTimeout(() => fetch(`/api/search?tab=${tab}&market=${market}&q=${encodeURIComponent(q)}`, { signal: c.signal }).then((r) => r.json()).then((r) => { setItems(r.items ?? []); setAct(0); }).catch(() => 0), q ? 140 : 0);
    return () => { clearTimeout(t); c.abort(); };
  }, [q, tab, market, open]);
  const go = (h: Hit) => {
    setOpen(false); setQ("");
    // on the chart, a symbol opens in the chart; elsewhere, its symbol page
    router.push(h.symbol && tab === "symbols" && path.startsWith("/chart") ? `/chart/${h.symbol}` : h.href);
  };
  return <>
    <button className="hsearch" onClick={() => setOpen(true)} aria-label="جست‌وجو"><Glass /><span className="hsearch-ph">جست‌وجو</span><kbd className="hsearch-kbd" dir="ltr">Ctrl K</kbd></button>
    {open && createPortal(<div className="so-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="so-bar">
        <Glass />
        <input ref={inp} className="so-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی نماد، نام شرکت، تحلیل یا کاربر"
          onKeyDown={(e) => {
            if (!items) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setAct((a) => Math.min(items.length - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
            else if (e.key === "Enter" && items[act]) go(items[act]);
          }} />
        {q && <button className="so-clear" onClick={() => { setQ(""); inp.current?.focus(); }}>پاک کردن</button>}
        <span className="so-sep" />
        <button className="so-x" onClick={() => setOpen(false)} aria-label="بستن">✕</button>
      </div>
      <div className="so-panel">
        <div className="so-tabs" role="tablist">{TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.fa}</button>)}</div>
        {tab === "symbols" && <div className="so-chips">{MARKETS.map((m) => <button key={m.id} className={market === m.id ? "on" : ""} onClick={() => setMarket(m.id)}>{m.fa}{market === m.id && m.id !== "all" && <span onClick={(e) => { e.stopPropagation(); setMarket("all"); }}> ✕</span>}</button>)}</div>}
        <div className="so-list">
          {items === null ? <p className="muted so-empty">…</p> : !items.length ? <p className="muted so-empty">چیزی پیدا نشد.</p>
            : items.map((h, i) => <button key={h.key} className={`so-row ${i === act ? "act" : ""}`} onMouseEnter={() => setAct(i)} onClick={() => go(h)}>
              {h.symbol && tab === "symbols" ? <SymbolIcon symbol={h.symbol} name={h.sub} market={h.market} size={40} />
                : <span className="so-ic">{tab === "people" ? h.title.slice(0, 1) : tab === "scripts" ? "ƒ" : "✎"}</span>}
              <span className="so-main"><b dir={tab === "symbols" ? "ltr" : undefined}>{h.title}</b><span><span className="so-sub">{h.sub}</span>{h.badge && <span className="so-badge">{h.badge}</span>}</span></span>
              <span className="so-src">{h.source ?? h.extra ?? ""}</span>
            </button>)}
        </div>
      </div>
    </div>, document.body)}
  </>;
}
