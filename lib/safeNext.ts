/** Where to go after signing in: only a path on this site, resolved the way the browser will resolve it. */
export function safeNext(value: string | null | undefined, fallback = "/market") {
  if (!value?.startsWith("/")) return fallback;
  const base = "http://site.invalid";
  try {
    const u = new URL(value, base);
    return u.origin === base && !u.pathname.startsWith("//") ? u.pathname + u.search + u.hash : fallback;
  } catch { return fallback; }
}
