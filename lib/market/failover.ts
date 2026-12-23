// Which source to ask first. A provider that could not be reached is asked last for a minute, so an outage
// (Binance blocked, international internet down) doesn't make every request wait for its timeout first.
import type { SourceRef } from "./types";

const COOLDOWN = 60_000;
const down = new Map<string, number>(); // provider → asked last until this time

/** The provider itself is unreachable (network, timeout, blocked, overloaded), not just this symbol missing on it. */
export const unreachable = (e: unknown) => {
  const x = e as Error; return x?.name === "TimeoutError" || x?.name === "AbortError" || x?.name === "TypeError" || /\b(403|418|429|451|5\d\d)\b/.test(x?.message ?? "");
};
export const markDown = (id: string, now = Date.now()) => { down.set(id, now + COOLDOWN); };
export const markUp = (id: string) => { down.delete(id); };
/** Sources in priority order, those of unreachable providers moved to the end. */
export function orderSources(sources: SourceRef[], now = Date.now()): SourceRef[] {
  const bad = (s: SourceRef) => (down.get(s.provider) ?? 0) > now;
  return [...sources.filter((s) => !bad(s)), ...sources.filter(bad)];
}
/** After the pause, one request tries the provider again; the others keep using the backup until it answers. */
export const claimRetry = (id: string, now = Date.now()) => { if (down.has(id)) markDown(id, now); };
/** A Binance symbol answered by an Iranian exchange: a real price, but of the domestic market, not the global one. */
export const isBackup = (sources: SourceRef[], used: string) => sources[0]?.provider === "binance" && used !== "binance";
