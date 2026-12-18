# Architecture decisions

1. **Starting markets: crypto, gold, FX** (free data, no contract). TSE end-of-day comes later; live TSE needs a data contract (spec §20).
2. **Own chart engine** (owner's decision, 2026-12-19). Canvas 2D, no dependency, no licence. Drawings are stored as (time, price).
3. **Modular monolith**: Next.js 15 + TypeScript + PostgreSQL (Timescale-ready) on one deploy; modules split by folder so they can become services later.
4. **Swappable sources**: each instrument lists providers in priority order; the registry falls through on failure and serves the last good copy, with source and time shown to the user.
5. **No foreign assets in the browser**: font and icons are self-hosted (spec §19).
6. **Auth**: email + scrypt, DB-backed opaque session cookie (httpOnly, SameSite=Lax), Origin check on writes, per-IP and per-account rate limits. Phone/OTP login is planned for phase 1.
7. **Design language**: inspired by professional chart terminals (TradingView-style layout and palette); no third-party brand assets.
8. **Live prices over SSE, not WebSocket, to the browser.** Next.js route handlers can stream SSE natively; it reconnects by itself and passes Iranian proxies on plain HTTPS. Upstream, one WebSocket per (symbol, timeframe) is shared by all viewers and closed 30 s after the last one leaves. Single-process hub for now; move to Redis pub/sub when running more than one instance.
9. **Candle archive** in Postgres (`candles`, NUMERIC prices). Every fetch is upserted; when all sources fail the archive is served, marked with its source and age.
10. **Never run `next build` in the dev folder while `next dev` runs**: it overwrites `.next` and the dev pages lose CSS/JS.
