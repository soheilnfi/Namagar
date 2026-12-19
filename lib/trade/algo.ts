// Phase 6: algorithmic trading. A script (own or from the marketplace) runs on closed bars and sends real
// orders through the same risk checks as a person: limits, sell-only, daily loss limit, kill switch.
// Real-money connections need ALGO_LIVE_ENABLED=1 (operator decision after legal review); the sandbox is always open.
import { tdb } from "./db";
import { sealCred, openCred } from "./envelope";
import { place, TradeError } from "./service";
import { ADAPTERS } from "./adapters";
import { getSeries } from "../market/registry";
import { compile, run, ScriptError } from "../script/lang";
import { TF_SECONDS, type Timeframe, type Candle } from "../market/types";

const fail = (m: string): never => { throw new TradeError(m); };
export const liveAlgoAllowed = (adapter: string) => adapter === "sandbox" || process.env.ALGO_LIVE_ENABLED === "1";
export const liveCopyAllowed = (adapter: string) => adapter === "sandbox" || process.env.COPY_TRADING_ENABLED === "1";

async function position(algoId: number) {
  return Number((await tdb.query("SELECT coalesce(sum(CASE WHEN side='buy' THEN filled_qty ELSE -filled_qty END),0)::float8 p FROM trade_orders WHERE origin=$1", [`algo:${algoId}`])).rows[0].p);
}

export async function algoOp(userId: number, a: any, ip?: string) {
  switch (a.act) {
    case "list": {
      const algos = (await tdb.query("SELECT a.id,a.connection_id,c.label,c.adapter,a.name,a.source,a.symbol,a.tf,a.inputs,a.qty::float8,a.status,a.last_signal,a.last_error,a.last_bar,a.created_at FROM trade_algos a JOIN trade_connections c ON c.id=a.connection_id WHERE a.user_id=$1 AND a.status<>'stopped' ORDER BY a.id DESC", [userId])).rows;
      for (const x of algos) x.position = await position(Number(x.id));
      const copies = (await tdb.query("SELECT id,leader_id,connection_id,ratio::float8,status,created_at FROM trade_copies WHERE follower_id=$1 AND status<>'stopped' ORDER BY id DESC", [userId])).rows;
      const leader = !!(await tdb.query("SELECT copy_leader FROM trade_settings WHERE user_id=$1", [userId])).rows[0]?.copy_leader;
      const followers = Number((await tdb.query("SELECT count(*) n FROM trade_copies WHERE leader_id=$1 AND status='active'", [userId])).rows[0].n);
      return { algos, copies, leader, followers, liveAlgo: process.env.ALGO_LIVE_ENABLED === "1", liveCopy: process.env.COPY_TRADING_ENABLED === "1" };
    }
    case "create": {
      const c = (await tdb.query("SELECT id,adapter,level FROM trade_connections WHERE id=$1 AND user_id=$2 AND status<>'revoked'", [Number(a.connectionId), userId])).rows[0] ?? fail("اتصال پیدا نشد");
      if (c.level !== "trade") fail("این اتصال فقط خواندنی است");
      if (!liveAlgoAllowed(c.adapter)) fail("معامله‌ی الگوریتمی روی حساب واقعی هنوز فعال نیست؛ فعلاً روی حساب آزمایشی اجرا کنید");
      if (!ADAPTERS[c.adapter]?.markets().some((m) => m.symbol === a.symbol)) fail("این نماد در این کارگزار معامله نمی‌شود");
      if (!(TF_SECONDS as Record<string, number>)[a.tf]) fail("بازه‌ی نامعتبر");
      if (!(Number(a.qty) > 0)) fail("مقدار نامعتبر");
      let prog; try { prog = compile(String(a.code)); } catch (e) { fail(e instanceof ScriptError ? `${e.where}: ${e.message}` : "کد نامعتبر"); }
      if (!prog!.isStrategy) fail("فقط استراتژی (با buy/sell) قابل اجراست");
      if ((await tdb.query("SELECT count(*)::int n FROM trade_algos WHERE user_id=$1 AND status='active'", [userId])).rows[0].n >= 5) fail("حداکثر ۵ الگوریتم فعال");
      const id = Number((await tdb.query("INSERT INTO trade_algos(user_id,connection_id,name,source,code,symbol,tf,inputs,qty) VALUES($1,$2,$3,$4,'\\x',$5,$6,$7,$8) RETURNING id",
        [userId, c.id, String(a.name).slice(0, 80), String(a.source).slice(0, 40), a.symbol, a.tf, JSON.stringify(a.inputs ?? {}), Number(a.qty)])).rows[0].id);
      await tdb.query("UPDATE trade_algos SET code=$2 WHERE id=$1", [id, sealCred({ code: String(a.code) }, `algo:${id}`)]);
      // start from the next bar: never act on a signal that is already in the past
      const closed = await closedBars(a.symbol, a.tf); await tdb.query("UPDATE trade_algos SET last_bar=$2 WHERE id=$1", [id, closed.at(-1)?.t ?? null]);
      await tdb.query("INSERT INTO trade_events(user_id,connection_id,kind,detail,ip) VALUES($1,$2,'algo-created',$3,$4)", [userId, c.id, JSON.stringify({ id, name: a.name, symbol: a.symbol, tf: a.tf, qty: a.qty, source: a.source }), ip ?? null]);
      return { id };
    }
    case "status": {
      const st = ["active", "paused", "stopped"].includes(a.status) ? a.status : fail("وضعیت نامعتبر");
      const r = await tdb.query("UPDATE trade_algos SET status=$3 WHERE id=$1 AND user_id=$2 AND status<>'stopped' RETURNING connection_id", [Number(a.id), userId, st]);
      if (r.rowCount) await tdb.query("INSERT INTO trade_events(user_id,connection_id,kind,detail,ip) VALUES($1,$2,'algo-status',$3,$4)", [userId, r.rows[0].connection_id, JSON.stringify({ id: a.id, status: st }), ip ?? null]);
      return { ok: true };
    }
    case "leader": {
      await tdb.query("INSERT INTO trade_settings(user_id,copy_leader) VALUES($1,$2) ON CONFLICT (user_id) DO UPDATE SET copy_leader=$2", [userId, !!a.value]);
      if (!a.value) await tdb.query("UPDATE trade_copies SET status='stopped' WHERE leader_id=$1 AND status<>'stopped'", [userId]);
      await tdb.query("INSERT INTO trade_events(user_id,kind,detail,ip) VALUES($1,'copy-leader',$2,$3)", [userId, JSON.stringify({ value: !!a.value }), ip ?? null]);
      return { ok: true };
    }
    case "follow": {
      const leaderId = Number(a.leaderId); if (leaderId === userId) fail("نمی‌توانید از خودتان کپی کنید");
      if (!(await tdb.query("SELECT copy_leader FROM trade_settings WHERE user_id=$1", [leaderId])).rows[0]?.copy_leader) fail("این کاربر کپی‌شدن را فعال نکرده است");
      const c = (await tdb.query("SELECT id,adapter,level FROM trade_connections WHERE id=$1 AND user_id=$2 AND status<>'revoked'", [Number(a.connectionId), userId])).rows[0] ?? fail("اتصال پیدا نشد");
      if (c.level !== "trade") fail("این اتصال فقط خواندنی است");
      if (!liveCopyAllowed(c.adapter)) fail("کپی‌تریدینگ روی حساب واقعی نیازمند مجوز است و هنوز فعال نیست؛ فعلاً روی حساب آزمایشی");
      const ratio = Number(a.ratio); if (!(ratio > 0 && ratio <= 10)) fail("نسبت بین ۰ و ۱۰");
      await tdb.query("INSERT INTO trade_copies(follower_id,leader_id,connection_id,ratio) VALUES($1,$2,$3,$4) ON CONFLICT (follower_id,leader_id,connection_id) DO UPDATE SET ratio=$4, status='active'", [userId, leaderId, c.id, ratio]);
      await tdb.query("INSERT INTO trade_events(user_id,connection_id,kind,detail,ip) VALUES($1,$2,'copy-follow',$3,$4)", [userId, c.id, JSON.stringify({ leaderId, ratio }), ip ?? null]);
      return { ok: true };
    }
    case "unfollow": {
      await tdb.query("UPDATE trade_copies SET status='stopped' WHERE id=$1 AND follower_id=$2", [Number(a.id), userId]);
      await tdb.query("INSERT INTO trade_events(user_id,kind,detail,ip) VALUES($1,'copy-unfollow',$2,$3)", [userId, JSON.stringify({ id: a.id }), ip ?? null]);
      return { ok: true };
    }
  }
  fail("عملیات نامعتبر");
}

async function closedBars(symbol: string, tf: string): Promise<Candle[]> {
  const t = tf as Timeframe; const now = Date.now() / 1000;
  return (await getSeries(symbol, t, 500)).candles.filter((c) => c.t + TF_SECONDS[t] <= now);
}

/** One pass over active algorithms: run on new closed bars, act on the last bar's signal. */
export async function runAlgos() {
  const algos = (await tdb.query(`SELECT a.*, c.adapter, s.automation_halted FROM trade_algos a JOIN trade_connections c ON c.id=a.connection_id
    LEFT JOIN trade_settings s ON s.user_id=a.user_id WHERE a.status='active' AND c.status<>'revoked'`)).rows;
  const cache = new Map<string, Candle[]>(); let sent = 0;
  for (const a of algos) {
    const setErr = (m: string | null, sig?: string) => tdb.query("UPDATE trade_algos SET last_error=$2, last_signal=coalesce($3,last_signal) WHERE id=$1", [a.id, m, sig ?? null]);
    try {
      if (a.automation_halted) continue;
      if (!liveAlgoAllowed(a.adapter)) { await setErr("معامله‌ی الگوریتمی روی حساب واقعی غیرفعال است"); continue; }
      const key = `${a.symbol}:${a.tf}`; if (!cache.has(key)) cache.set(key, await closedBars(a.symbol, a.tf));
      const bars = cache.get(key)!; const last = bars.at(-1); if (!last || bars.length < 2) continue;
      if (a.last_bar != null && Number(a.last_bar) >= last.t) continue;
      // claim the bar first so a crash or a second worker cannot act twice on it
      const claim = await tdb.query("UPDATE trade_algos SET last_bar=$2 WHERE id=$1 AND (last_bar IS NULL OR last_bar<$2)", [a.id, last.t]); if (!claim.rowCount) continue;
      const prog = compile(openCred<{ code: string }>(a.code, `algo:${a.id}`).code);
      const others: Record<string, Candle[]> = {}; for (const s of prog.securities) others[s] = (await getSeries(s, a.tf as Timeframe, 500)).candles;
      const r = run(prog, bars, { inputs: a.inputs, maxSteps: 5_000_000, others });
      const sig = r.signals.filter((s) => s.bar === bars.length - 1).at(-1);
      if (!sig) { await setErr(null); continue; }
      const pos = await position(Number(a.id)); let side: "buy" | "sell" | null = null; let qty = 0;
      if (sig.kind === "buy" && pos <= 0) { side = "buy"; qty = Number(a.qty); }
      else if ((sig.kind === "sell" || sig.kind === "exit") && pos > 0) { side = "sell"; qty = pos; }
      if (!side) { await setErr(null, `${sig.kind} (بدون اقدام)`); continue; }
      const res = await place(Number(a.user_id), { connectionId: Number(a.connection_id), symbol: a.symbol, side, type: "market", qty, tif: "gtc", clientId: `algo-${a.id}-${last.t}`, origin: `algo:${a.id}` });
      await setErr("error" in res && res.error ? res.error : null, sig.kind); sent++;
    } catch (e) { await setErr(e instanceof ScriptError ? `${e.where}: ${e.message}` : (e as Error).message.slice(0, 200)); }
  }
  return sent;
}
