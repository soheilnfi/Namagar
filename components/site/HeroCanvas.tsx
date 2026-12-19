"use client";
// Hero animation: a fan of thin market "streams" converging to one point (many sources → one view),
// with particles running along them and a dot-matrix disc that draws a rising price line. Canvas only,
// paused when off-screen or when the visitor prefers reduced motion.
import { useEffect, useRef } from "react";

export default function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext("2d")!; let raf = 0, w = 0, h = 0, dpr = 1, visible = true, t0 = performance.now();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const N = 90; type P = { line: number; s: number; v: number };
    const parts: P[] = Array.from({ length: 140 }, () => ({ line: Math.floor(Math.random() * N), s: Math.random(), v: 0.0015 + Math.random() * 0.004 }));
    // dot disc: a grid of dots inside a circle; a price path lights up the dots near it
    let dots: { x: number; y: number; d: number }[] = [];
    const price = (u: number) => 0.62 - u * 0.34 + Math.sin(u * 13) * 0.05 + Math.sin(u * 31) * 0.02;
    const resize = () => {
      const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cx = Math.min(w * 0.5, w - 620) * 0.48, cy = h * 0.52, R = Math.min(w * 0.18, h * 0.3); dots = [];
      for (let y = cy - R; y <= cy + R; y += 6) for (let x = cx - R; x <= cx + R; x += 6) { const dd = Math.hypot(x - cx, y - cy); if (dd <= R) dots.push({ x, y, d: dd / R }); }
    };
    const focal = () => ({ x: Math.min(w * 0.5, w - 620), y: h * 0.52 });
    const linePt = (i: number, s: number) => { // from the left edge (spread) to the focal point
      const f = focal(); const a = (i / (N - 1) - 0.5) * 2; const sx = -40, sy = h * 0.52 + a * h * 0.9;
      const cx1 = focal().x * 0.45, cy1 = h * 0.52 + a * h * 0.35; const u = 1 - s;
      return { x: u * u * sx + 2 * u * s * cx1 + s * s * f.x, y: u * u * sy + 2 * u * s * cy1 + s * s * f.y };
    };
    const draw = (now: number) => {
      const t = (now - t0) / 1000; ctx.clearRect(0, 0, w, h);
      const f = focal();
      // streams
      ctx.lineWidth = 0.6;
      for (let i = 0; i < N; i++) {
        ctx.strokeStyle = `rgba(255,255,255,${0.05 + 0.07 * (1 - Math.abs(i / (N - 1) - 0.5) * 2)})`; ctx.beginPath();
        for (let k = 0; k <= 24; k++) { const p = linePt(i, k / 24); k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke();
      }
      // beam out of the focal point
      const g = ctx.createLinearGradient(f.x, 0, w, 0); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(w, f.y); ctx.stroke();
      const glow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 90); glow.addColorStop(0, "rgba(160,190,255,.35)"); glow.addColorStop(1, "rgba(160,190,255,0)");
      ctx.fillStyle = glow; ctx.fillRect(f.x - 90, f.y - 90, 180, 180);
      // particles
      for (const p of parts) { if (!reduce) { p.s += p.v; if (p.s > 1) { p.s = 0; p.line = Math.floor(Math.random() * N); } }
        const q = linePt(p.line, p.s); ctx.fillStyle = `rgba(255,255,255,${0.25 + p.s * 0.7})`; ctx.fillRect(q.x, q.y, 1.6, 1.6); }
      // dot disc with a price path sweeping in
      const cx = Math.min(w * 0.5, w - 620) * 0.48, cy = h * 0.52, R = Math.min(w * 0.18, h * 0.3); const sweep = reduce ? 1 : (t * 0.18) % 1.4;
      for (const d of dots) {
        const u = (d.x - (cx - R)) / (2 * R); const py = cy - R + price(u) * 2 * R; const near = Math.abs(d.y - py); const lit = u < sweep && near < 7;
        const below = u < sweep && d.y > py; const a = lit ? 0.95 : below ? 0.22 * (1 - d.d * 0.6) : 0.07 + 0.08 * (1 - d.d);
        ctx.fillStyle = lit ? `rgba(120,200,255,${a})` : `rgba(140,170,230,${a})`; ctx.fillRect(d.x, d.y, 1.8, 1.8);
      }
      if (visible && !reduce) raf = requestAnimationFrame(draw);
    };
    resize(); const ro = new ResizeObserver(() => { resize(); if (reduce) draw(performance.now()); }); ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) raf = requestAnimationFrame(draw); });
    io.observe(cv); raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);
  return <canvas ref={ref} className="st-hero-cv" aria-hidden />;
}
