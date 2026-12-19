import { NextResponse } from "next/server";
import { api } from "@/lib/server/apikeys";
import { watch, queueOf } from "@/lib/tse/server";
// Off unless the operator has a redistribution licence for exchange data (spec §2, §16).
export const GET = api("data:read", async () => {
  if (process.env.API_TSE_ENABLED !== "1") return NextResponse.json({ error: "Tehran exchange data is not available over the API (redistribution licence pending)" }, { status: 403 });
  const s = await watch();
  return NextResponse.json({ at: s.at, rows: s.rows.filter((r) => r.kind === "stock").map((r) => ({ insCode: r.insCode, symbol: r.symbol, last: r.last, close: r.close, pct: r.lastPct, volume: r.volume, value: r.value, queue: queueOf(r), netIndividual: r.netIndividual })) });
});
