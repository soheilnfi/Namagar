// Fundamentals collector: the latest financial statements (Codal ن-۱۰) of every traded Tehran stock, reduced to the
// lines the screener needs (sales, profits, equity, assets, liabilities, operating cash flow) and stored in
// tse_fundamentals. The screener computes P/B, P/S, ROE and margins from them with the day's price.
// A stock is looked up again after RECHECK_DAYS, most traded first, a few at a time: Codal is a public site without a
// data contract and each stock costs up to six page requests.
// Run as its own process: `npm run tse-fundamentals` (needs an Iranian IP, like every tsetmc and Codal call).
// `--once` runs one batch; `--only <insCode>` one stock; `--batch N` stocks per run (default 25).
import { db } from "../lib/server/db.ts";
import { beat } from "../lib/server/health.ts";
import { watch, statements } from "../lib/tse/server.ts";
import { saveStatement } from "../lib/tse/fundStore.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const RECHECK_DAYS = Number(process.env.FUND_RECHECK_DAYS) || 5, BATCH = Number(arg("--batch")) || 25, only = arg("--only");
const SAMPLE = process.env.TSE_SAMPLE === "1";

async function batch() {
  const snap = await watch();
  // only the one stock the recorded sample holds statements for
  const stocks = snap.rows.filter((r) => r.kind === "stock" && r.close > 0 && (only ? r.insCode === only : SAMPLE ? r.symbol === "فولاد" : true)).sort((a, b) => b.value - a.value);
  const fresh = new Set((await db.query("SELECT ins_code FROM tse_fund_checks WHERE checked_at > now() - make_interval(days => $1)", [RECHECK_DAYS])).rows.map((r) => r.ins_code as string));
  const due = stocks.filter((r) => only || !fresh.has(r.insCode)).slice(0, BATCH);
  let found = 0, failed = 0;
  for (const r of due) {
    let ok = false, note: string | null = null;
    try {
      const st = await statements(r.symbol);
      if (!st) note = "صورت مالی پیدا نشد"; else if (await saveStatement(r.insCode, r.symbol, st)) { ok = true; found++; } else note = "سطرهای اصلی صورت مالی خوانده نشد";
    } catch (e) { failed++; note = (e as Error).message.slice(0, 200); }
    // a failed request is not a check: the stock is tried again in the next batch
    if (ok || !/codal \d|fetch|abort|timeout|network/i.test(note ?? "")) await db.query(
      `INSERT INTO tse_fund_checks(ins_code, symbol, checked_at, found, note) VALUES($1,$2,now(),$3,$4)
       ON CONFLICT (ins_code) DO UPDATE SET symbol=EXCLUDED.symbol, checked_at=now(), found=EXCLUDED.found, note=EXCLUDED.note`, [r.insCode, r.symbol, ok, note]);
    if (!SAMPLE) await sleep(1500);
  }
  return { stocks: stocks.length, due: due.length, found, failed };
}

const once = process.argv.includes("--once") || !!only;
do {
  let wait = 10 * 60_000;
  try {
    const r = await batch();
    console.log(new Date().toISOString(), "tse-fundamentals", JSON.stringify(r));
    // every request failing means the source is unreachable, not that the stocks have no statements
    const down = r.due > 0 && r.failed === r.due;
    await beat("tse-fundamentals", !down, down ? "کدال در دسترس نیست" : `${r.found}/${r.due}`, 3600);
    if (!r.due) wait = 60 * 60_000; // everything is fresh: look again in an hour
  } catch (e) { console.error(new Date().toISOString(), "tse-fundamentals", (e as Error).message); await beat("tse-fundamentals", false, (e as Error).message, 3600); }
  if (!once) await sleep(wait);
} while (!once);
await db.end(); process.exit(0);
