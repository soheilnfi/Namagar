import { NextRequest, NextResponse } from "next/server";
/** Reject cross-site state-changing requests (CSRF) by checking Origin. */
export function sameOrigin(req: NextRequest) {
  const o = req.headers.get("origin"); if (!o) return true;
  try { return new URL(o).host === req.headers.get("host"); } catch { return false; }
}
export const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
// Simple in-memory limiter per key (single instance; move to Redis when scaled).
const hits = new Map<string, number[]>();
export function limited(key: string, max: number, windowMs: number) {
  const now = Date.now(); const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(key, arr); return arr.length > max;
}
export const ip = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
/** Reserve one attempt within a budget. A refused call records nothing, so someone who keeps trying cannot extend the block. */
export function take(key: string, max: number, windowMs: number) {
  const now = Date.now(); const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  const ok = arr.length < max; if (ok) arr.push(now); hits.set(key, arr); return ok;
}
/** Hand back a reserved attempt that turned out not to count. */
export function giveBack(key: string) { hits.get(key)?.pop(); }
export function forget(key: string) { hits.delete(key); }
