"use client";
// Menu editor: the app menu and the website menu. The defaults stay in code; only what the operator changes
// (names, hidden items, order, a few links of their own) is stored, so pages added by a later release still appear.
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useEffect, useMemo, useState } from "react";
import { MAX_CUSTOM, NAV, editorView as view, sitePath, toOverride as override, type NavOverride, type SiteMenu, type VGroup, type VItem } from "@/lib/shell/nav";
import { SITE_MENU } from "@/components/site/menu";
import { act, Err, Section, Switch, useApi } from "./ui";

type Which = "nav" | "siteNav";
const APP: SiteMenu = NAV.map((g) => ({ fa: g.fa, cols: [{ items: g.items }] }));
const DEFAULTS: Record<Which, SiteMenu> = { nav: APP, siteNav: SITE_MENU };
const ICONS = [...new Set(NAV.flatMap((g) => g.items.map((i) => i.ic)))].sort();
const swap = <T,>(a: T[], i: number, j: number) => { if (j < 0 || j >= a.length) return a; const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b; };

export default function Menu() {
  const { data, error, reload } = useApi<{ settings: Record<Which, NavOverride> }>("/api/admin/settings");
  const [which, setWhich] = useState<Which>("nav"); const [v, setV] = useState<VGroup[] | null>(null);
  const [add, setAdd] = useState({ group: NAV[0].fa, href: "/", fa: "", sub: "", ic: "link" });
  const stored = data?.settings[which]; useEffect(() => { if (stored) setV(view(DEFAULTS[which], stored)); }, [stored, which]);
  const next = useMemo(() => (v ? override(DEFAULTS[which], v) : null), [v, which]);
  if (!data || !v || !next) return <Err e={error} />;
  const dirty = JSON.stringify(next) !== JSON.stringify(override(DEFAULTS[which], view(DEFAULTS[which], stored!)));
  const nCustom = v.reduce((a, g) => a + g.cols[0].items.filter((i) => i.custom).length, 0);
  const setG = (gi: number, p: Partial<VGroup>) => setV(v.map((g, i) => (i === gi ? { ...g, ...p } : g)));
  const setI = (gi: number, ci: number, ii: number, p: Partial<VItem> | null, move = 0) => setG(gi, { cols: v[gi].cols.map((c, k) => (k !== ci ? c : { ...c, items: move ? swap(c.items, ii, ii + move) : p ? c.items.map((x, n) => (n === ii ? { ...x, ...p } : x)) : c.items.filter((_, n) => n !== ii) })) });
  const taken = new Set(v.flatMap((g) => g.cols.flatMap((c) => c.items.map((i) => i.href))));
  const okAdd = add.fa.trim().length > 0 && sitePath(add.href) && !taken.has(add.href) && nCustom < MAX_CUSTOM;
  return <>
    <div className="row" style={{ marginBottom: 10 }}>
      {(["nav", "siteNav"] as Which[]).map((w) => <button key={w} className={`btn sm ${which === w ? "primary" : ""}`} onClick={async () => { if (w !== which && (!dirty || await askYes("تغییرهای ذخیره‌نشده‌ی این منو از بین می‌رود. ادامه؟"))) setWhich(w); }}>{w === "nav" ? "منوی برنامه" : "منوی سایت (صفحه‌ی اصلی و صفحه‌های شرکت)"}</button>)}
      <span style={{ flex: 1 }} />
      <button className="btn sm" disabled={!stored!.groups.length && !Object.keys(stored!.items).length && !stored!.custom.length && !dirty} onClick={async () => (await askYes("همه‌ی تغییرهای این منو پاک شود و به حالت پیش‌فرض برگردد؟")) && act("/api/admin/settings", { key: which, value: { groups: [], items: {}, custom: [] } }, "به پیش‌فرض برگشت", reload)}>بازگشت به پیش‌فرض</button>
      <button className="btn sm primary" disabled={!dirty} onClick={() => act("/api/admin/settings", { key: which, value: next }, "منو ذخیره شد", reload)}>ذخیره</button>
    </div>
    <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>نام یا توضیح خالی یعنی همان متن پیش‌فرض. بخشی که با فیچرفلگ خاموش است در منو نمی‌آید، حتی اگر این‌جا پنهان نباشد. صفحه‌هایی که در نسخه‌های بعدی اضافه شوند خودکار در جای پیش‌فرضشان دیده می‌شوند. اثر تا ۱۵ ثانیه.</p>
    {v.map((g, gi) => <Section key={g.id} title={g.fa.trim() || g.id} actions={<>
      <button className="btn sm" disabled={!gi} onClick={() => setV(swap(v, gi, gi - 1))} aria-label="بالاتر">↑</button><button className="btn sm" disabled={gi === v.length - 1} onClick={() => setV(swap(v, gi, gi + 1))} aria-label="پایین‌تر">↓</button>
      <Switch on={!g.hidden} onChange={(on) => setG(gi, { hidden: !on })} label="نمایش" /></>}>
      <div className="row" style={{ marginBottom: 8 }}><span className="muted">نام گروه</span><input value={g.fa} onChange={(e) => setG(gi, { fa: e.target.value })} placeholder={g.id} maxLength={40} style={{ width: 200 }} /></div>
      {g.cols.map((c, ci) => <div key={ci} className="scroll-x" style={{ opacity: g.hidden ? 0.5 : 1 }}>
        {c.title && <div className="muted" style={{ fontSize: 12, margin: "8px 0 2px" }}>ستون «{c.title}»</div>}
        <table className="tbl"><thead><tr><th style={{ width: 70 }}>ترتیب</th><th>نام</th><th>توضیح</th><th>نشانی</th><th style={{ width: 90 }}>نمایش</th></tr></thead><tbody>
          {c.items.map((i, ii) => <tr key={i.href} style={{ opacity: i.hidden ? 0.5 : 1 }}>
            <td><button className="btn sm" disabled={!ii} onClick={() => setI(gi, ci, ii, null, -1)} aria-label="بالاتر">↑</button> <button className="btn sm" disabled={ii === c.items.length - 1} onClick={() => setI(gi, ci, ii, null, 1)} aria-label="پایین‌تر">↓</button></td>
            <td><input value={i.fa} onChange={(e) => setI(gi, ci, ii, { fa: e.target.value })} placeholder={i.dFa} maxLength={60} style={{ width: "100%", minWidth: 130 }} /></td>
            <td><input value={i.sub} onChange={(e) => setI(gi, ci, ii, { sub: e.target.value })} placeholder={i.dSub} maxLength={120} style={{ width: "100%", minWidth: 180 }} /></td>
            <td dir="ltr" className="muted" style={{ fontSize: 12 }}>{i.href}{i.custom && <span className="chip" style={{ marginInlineStart: 6 }}>افزوده</span>}</td>
            <td>{i.custom ? <button className="btn sm danger" onClick={() => setI(gi, ci, ii, null)}>حذف</button> : <Switch on={!i.hidden} onChange={(on) => setI(gi, ci, ii, { hidden: !on })} />}</td></tr>)}
        </tbody></table>
      </div>)}
    </Section>)}
    {which === "nav" && <Section title={`پیوند تازه در منوی برنامه (${nCustom.toLocaleString("fa-IR")} از ${MAX_CUSTOM.toLocaleString("fa-IR")})`}>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>فقط صفحه‌های همین سایت، مثلاً یک صفحه‌ی ثابت (<span dir="ltr">/p/terms</span>) یا چارت یک نماد (<span dir="ltr">/chart/ETHUSDT</span>). پیوند به سایت‌های دیگر پذیرفته نمی‌شود.</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (!okAdd) return; const gi = v.findIndex((g) => g.id === add.group); if (gi < 0) return;
        setG(gi, { cols: v[gi].cols.map((c, k) => (k ? c : { ...c, items: [...c.items, { href: add.href, dFa: add.fa.trim(), dSub: add.sub.trim(), fa: add.fa.trim(), sub: add.sub.trim(), hidden: false, custom: true, ic: add.ic }] })) }); setAdd({ ...add, href: "/", fa: "", sub: "" }); }}>
        <Select value={add.group} onChange={(e) => setAdd({ ...add, group: e.target.value })}>{v.map((g) => <option key={g.id} value={g.id}>{g.fa.trim() || g.id}</option>)}</Select>
        <input value={add.href} onChange={(e) => setAdd({ ...add, href: e.target.value.trim() })} dir="ltr" placeholder="/p/terms" maxLength={200} style={{ width: 170 }} />
        <input value={add.fa} onChange={(e) => setAdd({ ...add, fa: e.target.value })} placeholder="نام" maxLength={60} style={{ width: 150 }} />
        <input value={add.sub} onChange={(e) => setAdd({ ...add, sub: e.target.value })} placeholder="توضیح (اختیاری)" maxLength={120} style={{ flex: 1, minWidth: 140 }} />
        <Select value={add.ic} onChange={(e) => setAdd({ ...add, ic: e.target.value })} aria-label="آیکون">{ICONS.map((x) => <option key={x} value={x}>{x}</option>)}</Select>
        <button className="btn sm primary" disabled={!okAdd}>افزودن</button>
      </form>
      {!sitePath(add.href) && <p className="note err">نشانی باید با / شروع شود و صفحه‌ای از همین سایت باشد.</p>}
      {taken.has(add.href) && add.href !== "/" && <p className="note err">این نشانی از قبل در منو هست.</p>}
    </Section>}
  </>;
}
