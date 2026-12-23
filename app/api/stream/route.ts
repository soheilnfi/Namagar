import { NextRequest } from "next/server";
import { subscribe } from "@/lib/server/live";
import { findInstrument } from "@/lib/market/instruments";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Server-Sent Events: one-way, auto-reconnecting, works through proxies on plain HTTP.
export async function GET(req: NextRequest) {
  // ?symbol= for the chart itself; ?symbols=A,B for the compared ones, all on one connection (browsers allow six per site)
  const many = req.nextUrl.searchParams.get("symbols"); const symbols = [...new Set((many ?? req.nextUrl.searchParams.get("symbol") ?? "").toUpperCase().split(","))];
  const tf = req.nextUrl.searchParams.get("tf") as Timeframe;
  if (symbols.length > (many ? 5 : 1) || symbols.some((s) => !findInstrument(s)) || !TIMEFRAMES.includes(tf)) return new Response("درخواست نامعتبر است", { status: 400 });

  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(ctrl) {
      const send = (s: string) => { try { ctrl.enqueue(enc.encode(s)); } catch { cleanup(); } };
      send("retry: 3000\n\n");
      // throttle to at most ~5 messages a second per bar and client
      const pending = new Map<string, string>(); // latest message per bar, so a bar's final close is never dropped
      const flush = setInterval(() => { for (const m of pending.values()) send(m); pending.clear(); }, 200);
      const unsubs = symbols.map((symbol) => subscribe(symbol, tf, (e) => {
        const msg = `event: ${e.type}\ndata: ${JSON.stringify(many ? { ...e, symbol } : e)}\n\n`;
        if (e.type === "bar") pending.set(`${symbol}:${e.candle.t}`, msg); else send(msg);
      }));
      const ping = setInterval(() => send(": ping\n\n"), 15_000);
      cleanup = () => { clearInterval(ping); clearInterval(flush); for (const u of unsubs) u(); cleanup = () => {}; };
      req.signal.addEventListener("abort", () => { cleanup(); try { ctrl.close(); } catch {} });
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
