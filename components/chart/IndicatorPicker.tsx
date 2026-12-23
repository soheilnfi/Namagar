"use client";
import { Icon } from "@/components/icons";
import { useMemo, useState } from "react";
import { LIBRARY, GROUP_FA, byId, type Group } from "@/lib/chart/library";
import { normalizeFa } from "@/lib/fmt";

/** Indicators not in the library but provided by the server (TSE only). */
export const IRAN_INDICATORS = [
  { id: "iran_power", fa: "قدرت خریدار حقیقی", en: "Buyer power" },
  { id: "iran_flow", fa: "ورود و خروج پول حقیقی", en: "Retail money flow" },
];
export type Template = { id: number; name: string; data: { overlays: unknown[]; studies: unknown[] } };

export function IndicatorPicker({ onAdd, onClose, tse, templates, onSaveTemplate, onApplyTemplate, onDeleteTemplate, loggedIn }: {
  onAdd: (id: string) => void; onClose: () => void; tse: boolean; loggedIn: boolean;
  templates: Template[]; onSaveTemplate: (name: string) => void; onApplyTemplate: (t: Template) => void; onDeleteTemplate: (id: number) => void;
}) {
  const [q, setQ] = useState(""); const [g, setG] = useState<Group | "all" | "iran" | "tpl">("all");
  const list = useMemo(() => {
    const n = normalizeFa(q);
    return LIBRARY.filter((i) => (g === "all" || i.group === g) && (!n || normalizeFa(i.fa).includes(n) || i.en.toLowerCase().includes(n) || i.id.includes(n)));
  }, [q, g]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal ind-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ind-head"><b>اندیکاتورها</b><button className="x" onClick={onClose}><Icon n="close" size={13} /></button></div>
        <input autoFocus placeholder="جست‌وجو (نام فارسی یا انگلیسی)…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onClose(); if (e.key === "Enter" && list[0]) onAdd(list[0].id); }} />
        <div className="ind-body">
          <nav className="ind-groups">
            <button className={g === "all" ? "on" : ""} onClick={() => setG("all")}>همه <span className="muted">{LIBRARY.length}</span></button>
            {(Object.keys(GROUP_FA) as Group[]).map((k) => <button key={k} className={g === k ? "on" : ""} onClick={() => setG(k)}>{GROUP_FA[k]}</button>)}
            {tse && <button className={g === "iran" ? "on" : ""} onClick={() => setG("iran")}>ویژه‌ی بورس ایران</button>}
            <button className={g === "tpl" ? "on" : ""} onClick={() => setG("tpl")}>قالب‌های من</button>
          </nav>
          <div className="ind-list">
            {g === "iran" ? IRAN_INDICATORS.map((i) => (
              <button key={i.id} onClick={() => onAdd(i.id)}><span>{i.fa}</span><span className="ltr muted">{i.en}</span></button>
            )) : g === "tpl" ? (
              <>
                {!loggedIn && <p className="muted" style={{ padding: 12 }}>برای ذخیره‌ی قالب، وارد حساب شوید.</p>}
                {loggedIn && <button onClick={() => { const n = prompt("نام قالب (مجموعه‌ی فعلی اندیکاتورها ذخیره می‌شود)"); if (n?.trim()) onSaveTemplate(n.trim()); }}><span>+ ذخیره‌ی اندیکاتورهای فعلی به‌عنوان قالب</span></button>}
                {templates.map((t) => (
                  <div key={t.id} className="tpl-row">
                    <button onClick={() => onApplyTemplate(t)}><span>{t.name}</span><span className="muted">{t.data.overlays.length + t.data.studies.length} اندیکاتور</span></button>
                    <button className="x" title="حذف قالب" onClick={() => onDeleteTemplate(t.id)}><Icon n="close" size={13} /></button>
                  </div>
                ))}
              </>
            ) : list.map((i) => (
              <button key={i.id} onClick={() => onAdd(i.id)}>
                <span>{i.fa}</span>
                <span className="ltr muted">{i.en} <span className="chip">{i.pane === "main" ? "روی قیمت" : "پنل جدا"}</span></span>
              </button>
            ))}
            {g !== "iran" && g !== "tpl" && !list.length && <p className="muted" style={{ padding: 12 }}>چیزی پیدا نشد.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Parameter editor for one indicator instance. */
export function ParamsEditor({ kind, params, color, onSave, onClose, src, tf, sources = [], timeframes = [], onExtra }: { kind: string; params: Record<string, number>; color?: string; onSave: (p: Record<string, number>, color?: string) => void; onClose: () => void;
  src?: string; tf?: string; sources?: { id: string; name: string }[]; timeframes?: string[]; onExtra?: (x: { src?: string; tf?: string }) => void }) {
  const ind = byId.get(kind); const [v, setV] = useState(params); const [c, setC] = useState(color); const [sv, setSv] = useState(src ?? ""); const [tv, setTv] = useState(tf ?? "");
  if (!ind) return null;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
        <div className="ind-head"><b>{ind.fa} <span className="ltr muted">{ind.en}</span></b><button className="x" onClick={onClose}><Icon n="close" size={13} /></button></div>
        <div style={{ padding: 14, display: "grid", gap: 10 }}>
          {ind.params.map((p) => (
            <label key={p.key} className="param-row"><span>{p.fa}</span>
              <input type="number" className="num" value={v[p.key] ?? p.def} min={p.min} max={p.max} step={p.step ?? 1} onChange={(e) => setV({ ...v, [p.key]: Number(e.target.value) })} />
            </label>
          ))}
          {color !== undefined && <label className="param-row"><span>رنگ</span><input type="color" value={c} onChange={(e) => setC(e.target.value)} /></label>}
          {onExtra && <label className="param-row"><span>ورودی</span><select value={sv} onChange={(e) => { setSv(e.target.value); if (e.target.value) setTv(""); }}>
            <option value="">قیمت نماد</option>{sources.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
          {onExtra && !sv && <label className="param-row"><span>تایم‌فریم</span><select value={tv} onChange={(e) => setTv(e.target.value)}>
            <option value="">همان چارت</option>{timeframes.map((t) => <option key={t} value={t}>{t}</option>)}{tv && !timeframes.includes(tv) && <option value={tv}>{tv}</option>}</select></label>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button className="btn sm" onClick={() => { setV(Object.fromEntries(ind.params.map((p) => [p.key, p.def]))); }}>پیش‌فرض</button>
            <button className="btn sm primary" onClick={() => { onExtra?.({ src: sv || undefined, tf: sv ? undefined : tv || undefined }); const clean: Record<string, number> = {}; for (const p of ind.params) { let x = Number(v[p.key] ?? p.def); if (!Number.isFinite(x)) x = p.def; if (p.min != null) x = Math.max(p.min, x); if (p.max != null) x = Math.min(p.max, x); clean[p.key] = x; } onSave(clean, c); }}>ذخیره</button>
          </div>
        </div>
      </div>
    </div>
  );
}
