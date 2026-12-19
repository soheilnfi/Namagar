// Worker-thread body for one backtest. It receives the request and the already-fetched candles and has
// nothing else: no database handle, no network calls (it never imports a fetching module). The parent
// caps its heap and wall time and terminates it on overrun.
import { parentPort, workerData } from "node:worker_threads";
import { runJob } from "../lib/backtest/validate.ts";
import { ScriptError } from "../lib/script/lang.ts";

try {
  const { req, data, limits } = workerData;
  parentPort!.postMessage({ ok: true, result: runJob(req, data, limits) });
} catch (e) {
  const msg = e instanceof ScriptError ? `${e.where ? e.where + ": " : ""}${e.message}` : e instanceof Error ? e.message : "خطای ناشناخته";
  parentPort!.postMessage({ ok: false, error: msg.slice(0, 300) });
}
