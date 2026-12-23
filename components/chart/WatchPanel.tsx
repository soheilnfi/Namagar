"use client";
import { askText, askYes, tell } from "@/components/ui/Dialog";
import SymbolIcon from "@/components/SymbolIcon";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Instrument, Quote } from "@/lib/market/types";
import { MARKET_FA } from "@/lib/market/instruments";
import { fmtNum, fmtPct, type Prefs } from "@/lib/fmt";
import { Icon } from "../icons";

type Item = { symbol: string; note?: string; color?: string };
type WL = { id: number; name: string; color: string | null; items: Item[]; columns: string[] };
const FLAGS = ["#f23645", "#ff9800", "#ffeb3b", "#089981", "#2962ff", "#9c27b0"];
const send = (url: string, body: unknown, method = "PUT") => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Right-hand watchlist panel. Signed in: several named server lists with notes and colour flags. Signed out: one local list. */
export function WatchPanel({ user, instruments, quotes, prefs, current, local, setLocal, onPick, onAdd, children }: {
  user: { displayName: string } | null; instruments: Instrument[]; quotes: Record<string, Quote>; prefs: Prefs; current: string;
  local: string[]; setLocal: (s: string[]) => void; onPick: (s: string) => void; onAdd: () => void; children?: ReactNode;
}) {
  const [lists, setLists] = useState<WL[]>([]); const [cur, setCur] = useState<number | null>(null); const [menu, setMenu] = useState(false);
  const [sort, setSort] = useState<null | "chg" | "sym">(null);
  const list = lists.find((l) => l.id === cur) ?? lists[0];
  const listRef = useRef(list); listRef.current = list;

  useEffect(() => {
    if (!user) return;
    fetch("/api/watchlists").then((r) => (r.ok ? r.json() : [])).then((ls: WL[]) => {
      setLists(ls); const saved = Number(localStorage.getItem("ng.wl.cur")); const pick = ls.find((l) => l.id === saved) ?? ls[0];
      if (pick) { setCur(pick.id); setLocal(pick.items.map((i) => i.symbol)); }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  const save = async (l: WL) => {
    setLists((ls) => ls.map((x) => (x.id === l.id ? l : x))); setLocal(l.items.map((i) => i.symbol));
    const r = await send("/api/watchlists", l); if (r.ok) setLists(await r.json());
  };
  // symbols added elsewhere (search "+") land in the current server list
  useEffect(() => {
    const l = listRef.current; if (!user || !l) return;
    const extra = local.filter((s) => !l.items.some((i) => i.symbol === s));
    if (extra.length) save({ ...l, items: [...l.items, ...extra.map((symbol) => ({ symbol }))] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local]);
  const choose = (id: number) => { const l = lists.find((x) => x.id === id); if (!l) return; setCur(id); localStorage.setItem("ng.wl.cur", String(id)); setLocal(l.items.map((i) => i.symbol)); setMenu(false); };
  const create = async () => { const n = await askText("نام واچ‌لیست جدید:"); if (!n?.trim()) return; const r = await send("/api/watchlists", { name: n.trim(), items: [] }); if (r.ok) { const ls: WL[] = await r.json(); setLists(ls); const nl = ls[ls.length - 1]; setCur(nl.id); localStorage.setItem("ng.wl.cur", String(nl.id)); setLocal([]); } setMenu(false); };
  const rename = async () => { if (!list) return; const n = await askText("نام تازه:", list.name); if (n?.trim()) save({ ...list, name: n.trim() }); setMenu(false); };
  const remove = async () => { if (!list || !(await askYes(`واچ‌لیست «${list.name}» حذف شود؟`))) return; const r = await fetch(`/api/watchlists?id=${list.id}`, { method: "DELETE" }); const j = await r.json(); if (!r.ok) return await tell(j.error); setLists(j); choose(j[0].id); };
  const exportCsv = () => { const rows = (list?.items ?? local.map((symbol) => ({ symbol } as Item))).map((i) => `${i.symbol},${(i.note ?? "").replace(/[,\n]/g, " ")}`); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["symbol,note\n" + rows.join("\n")], { type: "text/csv" })); a.download = `${list?.name ?? "watchlist"}.csv`; a.click(); setMenu(false); };
  const importCsv = () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".csv,.txt";
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f || f.size > 200_000) return;
      const syms = (await f.text()).split(/[\n,;\t ]+/).map((s) => s.trim().toUpperCase()).filter((s) => instruments.some((i) => i.symbol === s));
      if (!syms.length) return await tell("نماد معتبری در فایل پیدا نشد");
      if (list) save({ ...list, items: [...list.items, ...syms.filter((s) => !list.items.some((i) => i.symbol === s)).map((symbol) => ({ symbol }))] }); else setLocal([...new Set([...local, ...syms])]);
    };
    inp.click(); setMenu(false);
  };

  const items: Item[] = user && list ? list.items : local.map((symbol) => ({ symbol }));
  const sorted = sort === "sym" ? [...items].sort((a, b) => a.symbol.localeCompare(b.symbol)) : sort === "chg" ? [...items].sort((a, b) => (quotes[b.symbol]?.changePct ?? -1e9) - (quotes[a.symbol]?.changePct ?? -1e9)) : items;
  const del = (s: string) => { if (user && list) save({ ...list, items: list.items.filter((i) => i.symbol !== s) }); else setLocal(local.filter((x) => x !== s)); };
  const edit = (s: string, patch: Partial<Item>) => { if (user && list) save({ ...list, items: list.items.map((i) => (i.symbol === s ? { ...i, ...patch } : i)) }); };

  return (
    <aside className="rightpanel" dir="rtl">
      <div className="wl-head" style={{ position: "relative" }}>
        <button className="tb-btn" onClick={() => setMenu(!menu)} title="واچ‌لیست‌ها">{user && list ? list.name : "واچ‌لیست"} <Icon n="chev" size={14} /></button>
        <span style={{ display: "flex", gap: 2 }}>
          <button className="tb-btn" title="افزودن نماد" onClick={onAdd}><Icon n="plus" /></button>
        </span>
        {menu && (
          <div className="menu" style={{ right: 0, left: "auto", top: 34 }}>
            {user && <><h4>واچ‌لیست‌های من</h4>{lists.map((l) => <button key={l.id} onClick={() => choose(l.id)}><span>{l.name} <span className="muted">{l.items.length}</span></span>{l.id === list?.id && <Icon n="check" size={14} />}</button>)}
              <button onClick={create}>+ واچ‌لیست جدید</button><button onClick={rename}>تغییر نام</button><button onClick={remove}>حذف این واچ‌لیست</button></>}
            <h4>فایل</h4>
            <button onClick={importCsv}>وارد کردن از CSV</button><button onClick={exportCsv}>خروجی CSV</button>
            {!user && <p className="muted" style={{ padding: "6px 12px", fontSize: 11 }}>برای چند واچ‌لیست و یادداشت، وارد شوید.</p>}
          </div>
        )}
      </div>
      <div className="wl-cols"><button onClick={() => setSort(sort === "sym" ? null : "sym")}>نماد{sort === "sym" && <Icon n="down" size={11} />}</button><span style={{ textAlign: "left" }}>آخرین</span><button style={{ textAlign: "left" }} onClick={() => setSort(sort === "chg" ? null : "chg")}>تغییر{sort === "chg" && <Icon n="down" size={11} />}</button></div>
      <div className="wl-list">
        {sorted.map((it) => { const s = it.symbol; const qq = quotes[s]; const ins = instruments.find((i) => i.symbol === s); return (
          <div key={s} className={`wl-row ${s === current ? "sel" : ""}`} onClick={() => onPick(s)} style={it.color ? { boxShadow: `inset 3px 0 0 ${it.color}` } : undefined} title={it.note}>
            <span className="sym-cell"><SymbolIcon symbol={s} name={ins?.nameFa ?? qq?.nameFa} market={ins?.market ?? (s.startsWith("TSE_") ? "stock" : undefined)} size={22} /><span style={{ minWidth: 0 }}><span className="ltr" style={{ fontWeight: 600 }}>{s.startsWith("TSE_") ? qq?.nameFa?.split(" — ")[0] ?? s.slice(4) : s}</span>{it.note && <span className="muted" title={it.note}> <Icon n="edit" size={11} /></span>}<br /><span className="muted" style={{ fontSize: 10 }}>{ins ? (ins.market === "stock" ? ins.nameFa.split(" — ")[0] : MARKET_FA[ins.market]) : ""}</span></span></span>
            <span className="ltr" style={{ textAlign: "left" }}>{qq ? fmtNum(qq.last, prefs, ins && qq.last >= 1000 ? Math.min(ins.decimals, 2) : undefined) : "…"}</span>
            <span style={{ textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="wl-act">
                <button className="x" title="حذف" onClick={(e) => { e.stopPropagation(); del(s); }}><Icon n="close" size={13} /></button>
                {user && <button className="x" title="یادداشت" onClick={async (e) => { e.stopPropagation(); const n = await askText(`یادداشت برای ${s}:`, it.note ?? "", { empty: true, max: 300, multiline: true, ok: "ذخیره" }); if (n != null) edit(s, { note: n.slice(0, 300) || undefined }); }}><Icon n="edit" size={13} /></button>}
                {user && <button className="x" title="پرچم رنگی" onClick={(e) => { e.stopPropagation(); const k = it.color ? FLAGS.indexOf(it.color) : -1; edit(s, { color: k + 1 < FLAGS.length ? FLAGS[k + 1] : undefined }); }}><Icon n="flag" size={13} /></button>}
              </span>
              <span className={qq && qq.changePct >= 0 ? "up" : "down"}>{qq ? fmtPct(qq.changePct, prefs) : ""}</span></span>
          </div>); })}
        {!items.length && <p className="muted" style={{ padding: 12 }}>این واچ‌لیست خالی است.</p>}
      </div>
      {children}
    </aside>
  );
}
