"use client";
// Hovering a menu item, button or heading on the public site scrambles its letters and resolves them from the start
// of the line. A letter is only swapped for one that joins its neighbours the same way, so Persian words keep their
// shape and width. Nothing happens on touch screens or with reduced motion.
import { useEffect } from "react";

const ON = ".st-nav-g > button, .st-nav-a, .st-btn, .st-link, .st-col a, .st-foot a, .st-h1 > span, .st-h2 > span, .st-card, .st-dcard, .st-tile, .st-faq summary";
const TEXT = ".st-card h3, .st-dcard h3, .st-col a b, .st-tile b"; // inside bigger targets only the title plays
const SETS = ["بپتنیسشصضطظعغفقکگلمهح", "ادذرزژو", "ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghjkmnopqrstuvwxyz", "۰۱۲۳۴۵۶۷۸۹", "0123456789"];
const MS = 480;

export default function ScrambleHover() {
  useEffect(() => {
    if (!matchMedia("(hover: hover)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const running = new Map<Element, () => void>();
    const play = (el: HTMLElement) => {
      if (running.has(el)) return;
      const titles = el.querySelectorAll<HTMLElement>(TEXT); const roots = titles.length ? [...titles] : el.matches(".st-card, .st-dcard, .st-tile") ? [] : [el];
      const nodes: { n: Text; s: string }[] = [];
      for (const r of roots) { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode as Text; if (n.data.trim()) nodes.push({ n, s: n.data }); } }
      const total = nodes.reduce((a, x) => a + x.s.length, 0); if (!total || total > 90) return;
      // hold the box still while letters of slightly different widths pass through
      const held = roots.map((r) => { const b = r.getBoundingClientRect(); const o = [r.style.width, r.style.height, r.style.boxSizing] as const; if (getComputedStyle(r).display !== "inline") { r.style.boxSizing = "border-box"; r.style.width = `${b.width}px`; r.style.height = `${b.height}px`; } return { r, o }; });
      let raf = 0, last = 0; const t0 = performance.now(); const written = new Map<Text, string>();
      const end = () => {
        cancelAnimationFrame(raf); running.delete(el);
        for (const { n, s } of nodes) if (n.data === (written.get(n) ?? s)) n.data = s; // text changed meanwhile by the page stays
        for (const { r, o } of held) [r.style.width, r.style.height, r.style.boxSizing] = o;
      };
      const step = (now: number) => {
        const u = (now - t0) / MS; if (u >= 1) return end();
        if (now - last > 38) { last = now; let k = 0;
          for (const { n, s } of nodes) { let out = ""; for (const c of s) { const set = SETS.find((x) => x.includes(c)); out += !set || k++ / total < u * 1.15 - 0.15 ? c : set[Math.floor(Math.random() * set.length)]; } n.data = out; written.set(n, out); } }
        raf = requestAnimationFrame(step);
      };
      running.set(el, end); raf = requestAnimationFrame(step);
    };
    const over = (e: PointerEvent) => { const el = (e.target as Element).closest?.<HTMLElement>(ON); if (el && !el.contains(e.relatedTarget as Node | null)) play(el); };
    document.addEventListener("pointerover", over);
    return () => { document.removeEventListener("pointerover", over); for (const end of [...running.values()]) end(); };
  }, []);
  return null;
}
