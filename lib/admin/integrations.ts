// Display helpers of the admin "integrations" section that need no database.

/** A webhook address safe to show to staff: host and path stay, credentials and the query string (often a token) do not. */
export function maskUrl(raw: string): string {
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.host}${u.pathname}${u.search ? "?…" : ""}`;
  } catch { return "(نشانی نامعتبر)"; }
}

/** Daily series without gaps: a day with no row is a zero, so the bars keep an even time axis. `today` is YYYY-MM-DD. */
export function fillDays<T extends { day: string }>(rows: T[], days: number, today: string, zero: (day: string) => T): T[] {
  const by = new Map(rows.map((r) => [r.day.slice(0, 10), r]));
  const end = Date.parse(`${today}T00:00:00Z`); const out: T[] = [];
  for (let i = days - 1; i >= 0; i--) { const d = new Date(end - i * 86400_000).toISOString().slice(0, 10); out.push(by.get(d) ?? zero(d)); }
  return out;
}

/** `webhooks.last_status` is "<ISO time> <HTTP status | error: … | blocked: …>". Split it and say whether the delivery went through. */
export function hookStatus(last: string | null): { at: string | null; text: string; ok: boolean } | null {
  if (!last) return null;
  const i = last.indexOf(" "); const head = i < 0 ? "" : last.slice(0, i); const dated = !!head && Number.isFinite(Date.parse(head));
  const text = dated ? last.slice(i + 1) : last;
  return { at: dated ? head : null, text, ok: /^2\d\d$/.test(text) };
}
