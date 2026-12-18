# Architecture decisions

1. **Starting markets: crypto, gold, FX** (free data, no contract). TSE end-of-day comes later; live TSE needs a data contract (spec §20).
2. **Own chart engine** (owner's decision, 2026-12-19). Canvas 2D, no dependency, no licence. Drawings are stored as (time, price).
3. **Modular monolith**: Next.js 15 + TypeScript + PostgreSQL (Timescale-ready) on one deploy; modules split by folder so they can become services later.
4. **Swappable sources**: each instrument lists providers in priority order; the registry falls through on failure and serves the last good copy, with source and time shown to the user.
5. **No foreign assets in the browser**: font and icons are self-hosted (spec §19).
6. **Auth**: email + scrypt, DB-backed opaque session cookie (httpOnly, SameSite=Lax), Origin check on writes, per-IP and per-account rate limits. Phone/OTP login is planned for phase 1.
7. **Design language**: inspired by professional chart terminals (TradingView-style layout and palette); no third-party brand assets.
