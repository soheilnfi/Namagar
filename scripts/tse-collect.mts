// Intraday collector (phase 2): during the TSE session, stores a 5-level order-book snapshot of every
// traded stock every 30 s, so the board can show queue speed and order behaviour. Keeps 7 days.
// It also keeps the permanent daily archive (tse_daily): every few minutes in the session and once more after the
// close, the day's row of each stock is written over, so the last write holds the end-of-day board.
// Run as its own process: `npm run tse-collect` (needs an Iranian IP, like every tsetmc call).
import { db } from "../lib/server/db.ts";
import { beat } from "../lib/server/health.ts";
import { watch, marketOpen, queueOf } from "../lib/tse/server.ts";
import { saveDaily, tehranDay } from "../lib/tse/archive.ts";
import { tseSymbols } from "../lib/tse/symbols.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastPrune = 0;

let listedAt = 0;
let dailyAt = 0, wasOpen = false, closedDay = "";
/** The day's board into the permanent archive. Traded stocks and stocks sitting in a queue without a trade. */
async function archive() {
  const s = await watch();
  const rows = s.rows.filter((r) => r.kind === "stock" && r.close > 0 && (r.trades > 0 || queueOf(r)));
  const n = await saveDaily(rows.map((r) => ({ ...r, queue: queueOf(r) })), tehranDay());
  dailyAt = Date.now(); return n;
}
async function tick() {
  // the list of all instruments, twice a day, also outside the session
  if (Date.now() - listedAt > 12 * 3600_000) { const n = (await tseSymbols()).length; if (n) listedAt = Date.now(); }
  if (Date.now() - lastPrune > 6 * 3600_000) { await db.query("DELETE FROM tse_book WHERE t < now() - interval '7 days'"); lastPrune = Date.now(); }
  const open = marketOpen();
  // the closing auction and late corrections land after the session: one more write 20 minutes after the close
  if (wasOpen && !open) closedDay = tehranDay();
  wasOpen = open;
  if (!open && closedDay === tehranDay() && Date.now() - dailyAt > 20 * 60_000) { await archive(); closedDay = ""; }
  if (!open && !process.argv.includes("--force")) return; // --force: collect once outside the session (testing)
  if (Date.now() - dailyAt > 5 * 60_000) await archive();
  const s = await watch();
  const rows = s.rows.filter((r) => r.kind === "stock" && (r.trades > 0 || r.levels[0]?.bidQty || r.levels[0]?.askQty));
  if (!rows.length) return;
  const t = new Date();
  await db.query(
    `INSERT INTO tse_book(ins_code,t,last,volume,levels)
     SELECT * FROM unnest($1::text[], $2::timestamptz[], $3::numeric[], $4::bigint[], $5::jsonb[]) ON CONFLICT DO NOTHING`,
    [rows.map((r) => r.insCode), rows.map(() => t), rows.map((r) => r.last), rows.map((r) => r.volume),
      rows.map((r) => JSON.stringify(r.levels.map((l) => [l.bidQty, l.bidCount, l.bid, l.ask, l.askCount, l.askQty])))]);
}

const once = process.argv.includes("--once");
do {
  try { await tick(); await beat("tse-collect", true, null, 60); } catch (e) { console.error(new Date().toISOString(), "tse-collect", (e as Error).message); await beat("tse-collect", false, (e as Error).message, 60); }
  if (!once) await sleep(30_000);
} while (!once);
await db.end(); process.exit(0);
