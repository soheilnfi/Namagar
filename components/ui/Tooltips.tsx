"use client";
// One tooltip for the whole site: any element with title (or aria-label on an icon-only control) gets a soft
// bubble instead of the browser's raw tooltip. The title is parked in data-tip while hovered so the native one stays hidden.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Tip = { text: string; x: number; y: number; below: boolean };

export default function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null); const timer = useRef<number>(0); const cur = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (window.matchMedia("(hover: none)").matches) return;
    const restore = () => { const el = cur.current; if (el?.dataset.tip != null) { el.setAttribute("title", el.dataset.tip); delete el.dataset.tip; } cur.current = null; };
    const hide = () => { clearTimeout(timer.current); restore(); setTip(null); };
    const over = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null; if (!t?.closest) return;
      const el = t.closest<HTMLElement>("[title], button[aria-label], a[aria-label]");
      if (el === cur.current) return; hide(); if (!el || el.closest("[data-notip]")) return;
      const text = (el.getAttribute("title") ?? el.getAttribute("aria-label") ?? "").trim();
      if (!text || (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA")) return;
      // a labelled control whose text already says the same thing needs no tooltip
      if (!el.hasAttribute("title") && el.textContent?.trim() === text) return;
      cur.current = el; if (el.hasAttribute("title")) { el.dataset.tip = el.getAttribute("title")!; el.removeAttribute("title"); }
      timer.current = window.setTimeout(() => {
        if (cur.current !== el || !el.isConnected) return; const r = el.getBoundingClientRect();
        const below = r.top < 60; setTip({ text, x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below });
      }, 280);
    };
    document.addEventListener("mouseover", over, true); document.addEventListener("mousedown", hide, true); window.addEventListener("scroll", hide, true); window.addEventListener("blur", hide);
    return () => { document.removeEventListener("mouseover", over, true); document.removeEventListener("mousedown", hide, true); window.removeEventListener("scroll", hide, true); window.removeEventListener("blur", hide); hide(); };
  }, []);
  // keep the whole bubble on screen; the arrow stays over the control
  const box = useRef<HTMLDivElement>(null); const [shift, setShift] = useState(0);
  useLayoutEffect(() => { const el = box.current; if (!el || !tip) return setShift(0); const w = el.offsetWidth; const left = tip.x - w / 2, right = tip.x + w / 2;
    setShift(left < 8 ? 8 - left : right > window.innerWidth - 8 ? window.innerWidth - 8 - right : 0); }, [tip]);
  if (!tip) return null;
  return <div ref={box} className={`tipx ${tip.below ? "below" : ""}`} style={{ left: tip.x + shift, top: tip.y, ["--arr" as string]: `${-shift}px` }} role="tooltip">{tip.text}</div>;
}
