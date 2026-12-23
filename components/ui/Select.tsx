"use client";
// Drop-in for <select>: same children (<option>, <optgroup>), value, onChange, name. Our own list opens instead of the
// browser's; on phones the system picker stays, which is easier there. Keyboard: arrows, Home/End, typing, Enter, Esc.
import { Children, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/icons";
import { normalizeFa } from "@/lib/fmt";

type Opt = { value: string; label: ReactNode; text: string; disabled?: boolean; group?: string };
const textOf = (n: ReactNode): string => Array.isArray(n) ? n.map(textOf).join("") : n == null || typeof n === "boolean" ? "" : isValidElement(n) ? textOf((n as ReactElement<{ children?: ReactNode }>).props.children) : String(n);
function read(nodes: ReactNode, group?: string): Opt[] {
  return Children.toArray(nodes).flatMap((n) => {
    if (!isValidElement(n)) return []; const e = n as ReactElement<{ value?: string | number; label?: string; disabled?: boolean; children?: ReactNode }>; const p = e.props;
    if (e.type === "optgroup") return read(p.children, p.label);
    if (e.type === "option") { const text = textOf(p.children); return [{ value: String(p.value ?? text), label: p.children, text, disabled: p.disabled, group }]; }
    return read(p.children, group);
  });
}

export default function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { children, value, defaultValue, onChange, className = "", disabled, name, style, title } = props;
  const opts = useMemo(() => read(children), [children]);
  const [own, setOwn] = useState<string>(() => String(defaultValue ?? "")); const [open, setOpen] = useState(false); const [act, setAct] = useState(-1); const [touch, setTouch] = useState(false); const [q, setQ] = useState("");
  const native = useRef<HTMLSelectElement>(null); const btn = useRef<HTMLButtonElement>(null); const pop = useRef<HTMLDivElement>(null); const typed = useRef({ s: "", at: 0 }); const id = useId();
  const [pos, setPos] = useState<{ left: number; top: number; width: number; max: number; up: boolean } | null>(null);
  useEffect(() => setTouch(matchMedia("(hover: none)").matches), []);
  const cur = value !== undefined ? String(value) : own; const sel = opts.find((o) => o.value === cur) ?? (value === undefined && !own ? opts[0] : undefined);
  const long = opts.length > 12; const shown = q ? opts.filter((o) => normalizeFa(o.text).includes(normalizeFa(q))) : opts;

  const place = () => { const r = btn.current?.getBoundingClientRect(); if (!r) return; const below = innerHeight - r.bottom - 14, above = r.top - 14; const up = below < 220 && above > below; const width = Math.max(r.width, 150);
    setPos({ left: Math.max(8, Math.min(innerWidth - width - 8, r.right - width)), top: up ? r.top - 6 : r.bottom + 6, width, max: Math.min(340, up ? above : below), up }); };
  const show = () => { if (disabled) return; place(); setQ(""); setAct(Math.max(0, opts.findIndex((o) => o === sel))); setOpen(true); };
  const close = (focus = true) => { setOpen(false); if (focus) btn.current?.focus(); };
  // the hidden real <select> carries the change, so forms, FormData and onChange handlers work as with a plain one
  const pick = (o: Opt) => { if (o.disabled) return; close(); const el = native.current; if (!el || o.value === sel?.value) return; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, o.value); el.dispatchEvent(new Event("change", { bubbles: true })); };
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { const t = e.target as Node; if (!pop.current?.contains(t) && !btn.current?.contains(t)) close(false); };
    const moved = (e: Event) => { if (!pop.current?.contains(e.target as Node)) close(false); }; const resized = () => close(false);
    document.addEventListener("pointerdown", out, true); window.addEventListener("scroll", moved, true); window.addEventListener("resize", resized);
    return () => { document.removeEventListener("pointerdown", out, true); window.removeEventListener("scroll", moved, true); window.removeEventListener("resize", resized); };
  }, [open]);
  useLayoutEffect(() => { if (open) pop.current?.querySelector(`[data-i="${act}"]`)?.scrollIntoView({ block: "nearest" }); }, [open, act]);
  const move = (d: number) => { let i = act; for (let k = 0; k < shown.length; k++) { i = (i + d + shown.length) % shown.length; if (!shown[i]?.disabled) break; } setAct(i); };
  const key = (e: React.KeyboardEvent) => {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); } return; }
    e.stopPropagation();
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Home") { e.preventDefault(); setAct(0); } else if (e.key === "End") { e.preventDefault(); setAct(shown.length - 1); }
    else if (e.key === "Enter" || (e.key === " " && !long)) { e.preventDefault(); if (shown[act]) pick(shown[act]); } else if (e.key === "Escape") { e.preventDefault(); close(); } else if (e.key === "Tab") close(false);
    else if (!long && e.key.length === 1) { const t = typed.current; t.s = Date.now() - t.at > 700 ? e.key : t.s + e.key; t.at = Date.now(); const i = shown.findIndex((o) => normalizeFa(o.text).startsWith(normalizeFa(t.s))); if (i >= 0) setAct(i); }
  };
  const real = <select ref={native} name={name} value={value !== undefined ? value : own || undefined} required={props.required} disabled={disabled} onChange={(e) => { if (value === undefined) setOwn(e.target.value); onChange?.(e); }}
    {...(touch ? { className, style, title, "aria-label": props["aria-label"] } : { className: "sel-real", tabIndex: -1, "aria-hidden": true })}>{children}</select>;
  if (touch) return real;
  return <span className="sel-wrap" style={style}>
    {real}
    <button ref={btn} type="button" className={`sel ${className} ${open ? "open" : ""}`} disabled={disabled} title={title} aria-label={props["aria-label"]} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} onKeyDown={key} onClick={(e) => { e.preventDefault(); open ? close() : show(); }}>
      <span className="sel-v">{sel?.label ?? <span className="muted">انتخاب کنید</span>}</span><Icon n="chev" size={13} /></button>
    {open && pos && createPortal(<div ref={pop} className={`sel-pop ${pos.up ? "up" : ""}`} dir="rtl" style={{ left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.max }} onKeyDown={key} onClick={(e) => e.stopPropagation()}>
      {long && <div className="sel-q"><Icon n="search" size={14} /><input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }} placeholder="جست‌وجو…" aria-label="جست‌وجو در گزینه‌ها" /></div>}
      <div role="listbox" id={id} className="sel-list">{shown.map((o, i) => <div key={`${o.value}-${i}`}>
        {o.group && o.group !== shown[i - 1]?.group && <div className="sel-g">{o.group}</div>}
        <div role="option" data-i={i} aria-selected={o === sel} aria-disabled={o.disabled} className={`sel-o ${i === act ? "act" : ""} ${o === sel ? "on" : ""}`} onPointerMove={() => i !== act && setAct(i)} onClick={() => pick(o)}><span>{o.label}</span>{o === sel && <Icon n="check" size={14} />}</div>
      </div>)}{!shown.length && <p className="muted sel-none">چیزی پیدا نشد.</p>}</div>
    </div>, document.body)}
  </span>;
}
