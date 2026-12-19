"use client";
import { useEffect, useRef, useState } from "react";
import { ChartEngine, CARD_DARK, LIGHT, type ChartType, type Drawing, type Overlay, type Study } from "@/lib/chart/engine";
import { TF_SECONDS, type Timeframe } from "@/lib/market/types";
import { DEFAULT_PREFS, fmtNum, fmtTime, type Prefs } from "@/lib/fmt";

/** Read-only chart from a saved snapshot (share links, embeds). Live data, the sharer's indicators and drawings. */
export function SharedChart({ symbol, tf, type, overlays, studies, drawings, height = 520 }: { symbol: string; tf: string; type: string; overlays: Overlay[]; studies: Study[]; drawings: Drawing[]; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let prefs: Prefs = DEFAULT_PREFS; try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem("ng.prefs") || "{}") }; } catch {}
    const e = new ChartEngine(ref.current!, { theme: prefs.theme === "light" ? LIGHT : CARD_DARK, formatPrice: (x) => fmtNum(x, prefs, Math.abs(x) >= 1000 ? 0 : undefined), formatTime: (t, w) => fmtTime(t, prefs, w) });
    e.type = type as ChartType; e.overlays = overlays; e.studies = studies; e.setDrawings(drawings.map((d) => ({ ...d, locked: true })));
    fetch(`/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${tf}&limit=600`).then((r) => r.json()).then((s) => {
      if (!s.candles) return setErr(s.error ?? "دیتای چارت در دسترس نیست");
      e.setData(s.candles, TF_SECONDS[tf as Timeframe] ?? 86400);
    }).catch(() => setErr("دیتای چارت در دسترس نیست"));
    return () => e.destroy();
  }, [symbol, tf, type, overlays, studies, drawings]);
  return <div className="idea-chart" style={{ height }}>{err && <div className="muted" style={{ padding: 20 }}>{err}</div>}<canvas ref={ref} /></div>;
}
