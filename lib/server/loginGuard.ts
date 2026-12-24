// Sign-in throttling. Only failed attempts count, and a stranger hammering an address must not lock its owner out:
// the tight limit is per (email, client address); the account-wide one is looser and skipped on a device that has
// signed in to this account before.
import { createHash } from "node:crypto";
import { open, seal } from "./crypto";
import { forget, giveBack, take } from "./http";

const WINDOW = 900_000;
export const PAIR_LIMIT = 8;
export const ACCOUNT_LIMIT = 30;

/** Reserves a slot before the password is checked (so parallel guesses cannot slip past); null when over the limit. */
export function loginAttempt(email: string, ip: string, trusted: boolean) {
  const pair = `login:${email}|${ip}`; const all = `login:${email}`;
  if (!take(pair, PAIR_LIMIT, WINDOW)) return null;
  if (!trusted && !take(all, ACCOUNT_LIMIT, WINDOW)) { giveBack(pair); return null; }
  const release = () => { if (!trusted) giveBack(all); };
  return {
    /** Right password, second step still to come: not a failure. */
    notAFailure() { giveBack(pair); release(); },
    succeeded() { forget(pair); release(); },
  };
}

export const DEVICE_COOKIE = "ng_device";
export const DEVICE_DAYS = 180;
// tied to the password hash, so changing the password also forgets every remembered device
const mark = (passwordHash: string) => createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
export function deviceToken(userId: number, passwordHash: string): string | null {
  try { return seal({ u: userId, p: mark(passwordHash) }, "device").toString("base64url"); } catch { return null; }
}
export function trustedDevice(token: string | undefined, userId: number, passwordHash: string) {
  if (!token) return false;
  try { const t = open<{ u: number; p: string }>(Buffer.from(token, "base64url"), "device"); return t.u === userId && t.p === mark(passwordHash); }
  catch { return false; }
}
