import { NextRequest } from "next/server";
import { subscribe } from "@/lib/server/live";
import { findInstrument } from "@/lib/market/instruments";
import { TIMEFRAMES, type Timeframe } from "@/lib/market/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Server-Sent Events: one-way, auto-reconnecting, works through proxies on plain HTTP.
export async function GET(req: NextRequest) {
  const symbol = (req.nextUrl.searchParams.get("symbol") || "").toUpperCase();
  const tf = req.nextUrl.searchParams.get("tf") as Timeframe;
  if (!findInstrument(symbol) || !TIMEFRAMES.includes(tf)) return new Response("bad request", { status: 400 });

  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(ctrl) {
      const send = (s: string) => { try { ctrl.enqueue(enc.encode(s)); } catch { cleanup(); } };
      send("retry: 3000\n\n");
      // throttle to at most ~4 bar messages a second per client
      const pending = new Map<number, string>(); // latest message per bar, so a bar's final close is never dropped
      const flush = setInterval(() => { for (const m of pending.values()) send(m); pending.clear(); }, 250);
      const unsub = subscribe(symbol, tf, (e) => {
        const msg = `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;
        if (e.type === "bar") pending.set(e.candle.t, msg); else send(msg);
      });
      const ping = setInterval(() => send(": ping\n\n"), 15_000);
      cleanup = () => { clearInterval(ping); clearInterval(flush); unsub(); cleanup = () => {}; };
      req.signal.addEventListener("abort", () => { cleanup(); try { ctrl.close(); } catch {} });
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
