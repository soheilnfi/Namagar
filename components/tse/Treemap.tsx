"use client";
import { useEffect, useRef, useState } from "react";
import { squarify } from "@/lib/tse/treemap";

export type Cell = { id: string; label: string; v: number; pct: number; href?: string; title?: string };
/** Heat map: area = value, colour = % change (red ↔ green, clamped at ±5%). */
export default function Treemap({ cells, height = 380, onPick }: { cells: Cell[]; height?: number; onPick?: (c: Cell) => void }) {
  const ref = useRef<HTMLDivElement>(null); const [w, setW] = useState(0);
  useEffect(() => { const el = ref.current!; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  const rects = w ? squarify(cells.map((c) => ({ v: c.v, d: c })), { x: 0, y: 0, w, h: height }) : [];
  const color = (p: number) => {
    const k = Math.min(1, Math.abs(p) / 5); const a = 0.25 + 0.75 * k;
    return p >= 0 ? `rgba(8,153,129,${a})` : `rgba(242,54,69,${a})`;
  };
  return (
    <div ref={ref} style={{ position: "relative", height, direction: "ltr" }}>
      {rects.map((r) => (
        <button key={r.d.id} title={r.d.title ?? r.d.label} onClick={() => onPick?.(r.d)}
          style={{ position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h, background: color(r.d.pct), border: "1px solid var(--bg)", color: "#fff", overflow: "hidden", padding: 2, fontSize: Math.max(9, Math.min(14, Math.sqrt(r.w * r.h) / 7)), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.3, cursor: onPick ? "pointer" : "default" }}>
          {r.w > 34 && r.h > 18 && <span style={{ fontWeight: 700, direction: "rtl" }}>{r.d.label}</span>}
          {r.w > 40 && r.h > 34 && <span className="num" style={{ fontSize: "0.85em", textAlign: "center" }}>{(r.d.pct >= 0 ? "+" : "") + r.d.pct.toFixed(2)}%</span>}
        </button>
      ))}
    </div>
  );
}
