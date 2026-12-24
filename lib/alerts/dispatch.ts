// Deliveries run beside the evaluation loop. A lane (one user's webhook, one user's other channels) runs one job at a
// time and at most `concurrency` lanes run at once, so a receiver that hangs delays its own owner and nobody else.
type Job = () => Promise<unknown>;
export function createDispatcher(concurrency = 50, perLane = 100) {
  const lanes = new Map<string, Job[]>(); const ready: string[] = []; const waiting: (() => void)[] = []; let running = 0;
  const pump = () => {
    while (running < concurrency && ready.length) {
      const key = ready.shift()!; const queue = lanes.get(key)!; const job = queue.shift()!; running++;
      Promise.resolve().then(job).catch((e) => console.warn("deliver", key, (e as Error).message)).finally(() => {
        running--; if (queue.length) ready.push(key); else lanes.delete(key);
        pump(); if (!running && !ready.length) for (const done of waiting.splice(0)) done();
      });
    }
  };
  return {
    push(key: string, job: Job) {
      let queue = lanes.get(key); if (!queue) { lanes.set(key, (queue = [])); ready.push(key); }
      if (queue.length >= perLane) queue.shift(); // a lane this far behind drops its oldest message; the event itself is stored
      queue.push(job); pump();
    },
    /** Resolves when nothing is queued or running. */
    idle: () => new Promise<void>((done) => (!running && !ready.length ? done() : waiting.push(done))),
  };
}
/** After three failures in a row a receiver is left alone for a while, longer each time, up to an hour. */
export function createBackoff(now: () => number = Date.now) {
  const bad = new Map<number, { n: number; until: number }>();
  return {
    paused: (id: number) => (bad.get(id)?.until ?? 0) > now(),
    record(id: number, ok: boolean) {
      if (ok) return void bad.delete(id);
      const n = (bad.get(id)?.n ?? 0) + 1; bad.set(id, { n, until: n < 3 ? 0 : now() + Math.min(n - 2, 12) * 5 * 60_000 });
    },
  };
}
