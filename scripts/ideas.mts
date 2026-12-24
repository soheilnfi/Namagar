// Idea tracker (spec §12): checks open ideas against later prices and marks them
// "target", "stop" or "expired". Runs every 5 minutes, oldest-checked first.
import { db } from "../lib/server/db.ts";
import { getSeries } from "../lib/market/registry.ts";
import { judgedBars, resolve, ideaReturn, type Dir } from "../lib/social/outcome.ts";
import { TF_SECONDS, type Timeframe } from "../lib/market/types.ts";

const FA: Record<string, string> = { target: "به هدف رسید", stop: "به حد ضرر خورد", expired: "به پایان مهلت رسید" };

export async function checkIdeas(batch = 50) {
  const r = await db.query(`SELECT id,user_id,symbol,tf,direction,entry::float8 AS entry,target::float8 AS target,stop::float8 AS stop,
      extract(epoch FROM created_at)::bigint AS created,extract(epoch FROM horizon_at)::bigint AS horizon,title
    FROM ideas WHERE status='open' ORDER BY checked_at NULLS FIRST LIMIT $1`, [batch]);
  let done = 0;
  for (const i of r.rows) {
    try {
      const tf = i.tf as Timeframe; const now = Math.floor(Date.now() / 1000);
      const bars = Math.min(1000, Math.ceil((Math.min(now, Number(i.horizon)) - Number(i.created)) / TF_SECONDS[tf]) + 3);
      const s = await getSeries(i.symbol, tf, Math.max(bars, 2));
      // never judge price action from before publication: minute bars stand in for the bar the idea was published in
      const fine = tf === "1m" ? [] : (await getSeries(i.symbol, "1m", 1000).catch(() => ({ candles: [] }))).candles;
      const judged = judgedBars(s.candles, TF_SECONDS[tf], fine, 60, Number(i.created), Number(i.horizon), now);
      const o = resolve(i.direction as Dir, i.entry, i.target, i.stop, Number(i.created), Number(i.horizon), judged, now);
      if (o.status === "open") { await db.query("UPDATE ideas SET checked_at=now() WHERE id=$1", [i.id]); continue; }
      await db.query("UPDATE ideas SET status=$2, resolved_at=to_timestamp($3), resolved_price=$4, checked_at=now() WHERE id=$1 AND status='open'", [i.id, o.status, o.at, o.price]);
      const ret = ideaReturn(i.direction as Dir, i.entry, o.price!);
      await db.query("INSERT INTO alert_events(user_id,message,link) VALUES($1,$2,$3)", [i.user_id, `تحلیل «${i.title}» ${FA[o.status]} (${ret >= 0 ? "+" : ""}${ret.toFixed(1)}٪)`, `/ideas/${i.id}`]);
      done++;
    } catch (e) { await db.query("UPDATE ideas SET checked_at=now() WHERE id=$1", [i.id]); console.error("idea", i.id, (e as Error).message); }
  }
  return { checked: r.rowCount, resolved: done };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const once = process.argv.includes("--once");
  const tick = async () => { try { const x = await checkIdeas(); if (x.checked) console.log(new Date().toISOString(), x); } catch (e) { console.error(e); } };
  await tick();
  if (once) await db.end(); else setInterval(tick, 5 * 60_000);
}
