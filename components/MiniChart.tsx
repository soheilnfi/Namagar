"use client";
import { useEffect, useRef } from "react";
import { ChartEngine, CARD_DARK, LIGHT, type ChartType } from "@/lib/chart/engine";
import type { Candle } from "@/lib/market/types";
import { DEFAULT_PREFS, fmtNum, fmtTime, type Prefs } from "@/lib/fmt";

/** Read-only chart for tool pages: a value series drawn as a line/area. */
export default function MiniChart({ points, type = "area", suffix = "", interval = 86400 }: { points: { t: number; v: number }[] | Candle[]; type?: ChartType; suffix?: string; interval?: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const eng = useRef<ChartEngine | null>(null);
  useEffect(() => {
    let prefs: Prefs = DEFAULT_PREFS; try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem("ng.prefs") || "{}") }; } catch {}
    const e = new ChartEngine(ref.current!, { theme: prefs.theme === "light" ? LIGHT : CARD_DARK, formatPrice: (p) => fmtNum(p, prefs, Math.abs(p) < 100 ? 2 : 0) + suffix, formatTime: (t, w) => fmtTime(t, prefs, w) });
    e.type = type; eng.current = e; return () => e.destroy();
  }, [type, suffix]);
  useEffect(() => {
    const c: Candle[] = (points as (Candle | { t: number; v: number })[]).map((p) => ("v" in p && !("c" in p) ? { t: p.t, o: p.v, h: p.v, l: p.v, c: p.v, v: 0 } : (p as Candle)));
    eng.current?.setData(c, interval);
  }, [points, interval]);
  return <div className="mini-chart"><canvas ref={ref} /></div>;
}
