// Create a paper-trading contest: npm run contest -- --title "مسابقه‌ی دی" --currency IRT --initial 100000000 --days 30 [--start 2026-12-22]
import { db } from "../lib/server/db.ts";
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const title = arg("title"), currency = arg("currency") ?? "IRT", initial = Number(arg("initial") ?? (currency === "IRT" ? 100_000_000 : 10_000)), days = Number(arg("days") ?? 30);
const start = arg("start") ? new Date(arg("start")!) : new Date();
if (!title || !["IRT", "USDT"].includes(currency) || !(initial > 0) || !(days > 0)) { console.error("usage: --title T --currency IRT|USDT --initial N --days N [--start YYYY-MM-DD]"); process.exit(1); }
const r = await db.query("INSERT INTO contests(title,currency,initial,starts_at,ends_at) VALUES($1,$2,$3,$4,$5) RETURNING id", [title, currency, initial, start, new Date(start.getTime() + days * 864e5)]);
console.log("contest", r.rows[0].id); await db.end();
