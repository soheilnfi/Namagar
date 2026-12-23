"use client";
// One tooltip for the whole site: any element with title or data-tip (or aria-label on an icon-only control) gets a soft
// bubble instead of the browser's raw tooltip. The title is parked in data-tip while hovered so the native one stays hidden.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Tip = { text: string; x: number; y: number; below: boolean };

export default function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null); const timer = useRef<number>(0); const cur = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (window.matchMedia("(hover: none)").matches) return;
    // The title stays parked for as long as the pointer is on the element, also after a click or a scroll: giving it
    // back any earlier makes the browser show its own tooltip.
    const park = (el: HTMLElement) => { const t = el.getAttribute("title"); if (t != null) { el.dataset.tip = t; el.dataset.tipParked = ""; el.removeAttribute("title"); } };
    // a control can change its title while hovered (pause → resume)
    const changed = new MutationObserver(() => { const el = cur.current; if (el?.hasAttribute("title")) { park(el); setTip((x) => x && { ...x, text: el.dataset.tip!.trim() }); } });
    const hide = () => { clearTimeout(timer.current); setTip(null); };
    const leave = () => {
      hide(); changed.disconnect(); const el = cur.current; cur.current = null;
      if (el?.dataset.tipParked != null) { if (!el.hasAttribute("title")) el.setAttribute("title", el.dataset.tip!); delete el.dataset.tip; delete el.dataset.tipParked; }
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return; const t = e.target as HTMLElement | null; if (!t?.closest) return;
      const el = t.closest<HTMLElement>("[title], [data-tip], button[aria-label], a[aria-label]");
      if (el === cur.current) return; leave(); if (!el || el.closest("[data-notip]")) return;
      const text = (el.getAttribute("title") ?? el.dataset.tip ?? el.getAttribute("aria-label") ?? "").trim(); if (!text) return;
      // a labelled control whose text already says the same thing needs no tooltip
      if (!el.hasAttribute("title") && !el.dataset.tip && el.textContent?.trim() === text) return;
      cur.current = el; park(el); changed.observe(el, { attributes: true, attributeFilter: ["title"] });
      timer.current = window.setTimeout(() => {
        if (cur.current !== el || !el.isConnected) return; const r = el.getBoundingClientRect();
        const below = r.top < 60; setTip({ text: (el.dataset.tip ?? text).trim(), x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below });
      }, 280);
    };
    const root = document.documentElement;
    // pointer events, because disabled buttons send no mouse events
    document.addEventListener("pointerover", over, true); root.addEventListener("pointerleave", leave); document.addEventListener("pointerdown", hide, true); window.addEventListener("scroll", hide, true); window.addEventListener("blur", hide);
    return () => { document.removeEventListener("pointerover", over, true); root.removeEventListener("pointerleave", leave); document.removeEventListener("pointerdown", hide, true); window.removeEventListener("scroll", hide, true); window.removeEventListener("blur", hide); leave(); };
  }, []);
  // keep the whole bubble on screen; the arrow stays over the control
  const box = useRef<HTMLDivElement>(null); const [shift, setShift] = useState(0);
  useLayoutEffect(() => { const el = box.current; if (!el || !tip) return setShift(0); const w = el.offsetWidth; const left = tip.x - w / 2, right = tip.x + w / 2;
    setShift(left < 8 ? 8 - left : right > window.innerWidth - 8 ? window.innerWidth - 8 - right : 0); }, [tip]);
  if (!tip) return null;
  return <div ref={box} className={`tipx ${tip.below ? "below" : ""}`} style={{ left: tip.x + shift, top: tip.y, ["--arr" as string]: `${-shift}px` }} role="tooltip">{tip.text}</div>;
}
