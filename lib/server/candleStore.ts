// Candle archive in Postgres. Live sources write here; when every source is
// down, reads fall back here so the chart still opens (spec §2).
import { db } from "./db";
import type { Candle, Timeframe } from "../market/types";

const enabled = () => !!process.env.DATABASE_URL;

export async function saveCandles(symbol: string, tf: Timeframe, candles: Candle[], source: string) {
  if (!enabled() || !candles.length) return;
  const col = <K extends keyof Candle>(k: K) => candles.map((c) => String(c[k]));
  await db.query(
    `INSERT INTO candles(symbol,tf,t,o,h,l,c,v,source)
     SELECT $1,$2,to_timestamp(t::double precision),o::numeric,h::numeric,l::numeric,c::numeric,v::numeric,$9
     FROM unnest($3::text[],$4::text[],$5::text[],$6::text[],$7::text[],$8::text[]) AS x(t,o,h,l,c,v)
     ON CONFLICT (symbol,tf,t) DO UPDATE SET o=EXCLUDED.o,h=EXCLUDED.h,l=EXCLUDED.l,c=EXCLUDED.c,v=EXCLUDED.v,source=EXCLUDED.source`,
    [symbol, tf, col("t"), col("o"), col("h"), col("l"), col("c"), col("v"), source],
  );
}

export async function loadCandles(symbol: string, tf: Timeframe, limit: number): Promise<{ candles: Candle[]; source: string } | null> {
  if (!enabled()) return null;
  const r = await db.query(
    `SELECT extract(epoch FROM t)::bigint AS t,o,h,l,c,v,source FROM
       (SELECT * FROM candles WHERE symbol=$1 AND tf=$2 AND l > 0 AND o > 0 AND ($4 OR source=(SELECT source FROM candles WHERE symbol=$1 AND tf=$2 ORDER BY t DESC LIMIT 1)) ORDER BY t DESC LIMIT $3) x ORDER BY t`,
    // rows with a zero low are no-trade days archived before the provider learned to skip them: never drawn
    // exchanges open their intraday bars at different minutes, so one source only; days are aligned and can be joined
    [symbol, tf, limit, tf === "1D" || tf === "1W" || tf === "1M"],
  );
  if (!r.rows.length) return null;
  return {
    candles: r.rows.map((x) => ({ t: Number(x.t), o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })),
    source: r.rows[r.rows.length - 1].source,
  };
}
