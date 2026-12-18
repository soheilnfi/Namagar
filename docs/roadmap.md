# Roadmap (from spec §21)

## Phase 0 — foundation (in progress)
- [x] Next.js app, RTL, Jalali, Persian digits, IRANYekanX (dots 2)
- [x] Swappable data layer: Binance (global crypto, gold via PAXG), Nobitex (toman prices)
- [x] Own chart engine: 5 chart types, volume, SMA/EMA/BB, RSI/MACD, 6 drawing tools, log scale, dark/light
- [x] Account (email), sessions, server-synced watchlist
- [x] Archive candles in Postgres; serve the archive when every source is down
- [x] Background ingest job (`npm run ingest`, 15 min rounds) + `/api/health` feed freshness
- [x] Live prices: shared upstream WebSocket per symbol → SSE to browsers, polling fallback, gap refill on reconnect
- [x] Iranian data: Wallex as second toman source; coin, 18k gram, mesghal, free USD/EUR (tgju, end of day)
- [~] TSE end-of-day (tsetmc provider written; reachable only from Iran, untested)
- [x] Save chart settings and drawings per account (local work uploaded on first sign-in)
- [x] Mobile layout (bottom bar, tool strip, pinch zoom) and installable PWA with offline page
- [x] CI (GitHub Actions), Docker image + compose (db, migrate, web, ingest)
- [ ] Choose the Iranian host and deploy; uptime alert on `/api/health`
Exit: smooth chart with correct data on mobile and desktop.

## Phase 1 — usable product
Gold/crypto tools (bubble, spreads, ratios), alerts, visual screener, manual portfolio, subscription and payment. Exit: first paying users + independent pen test.

## Phases 2–6
TSE live + order book reading + fundamentals + options → scripting/backtest/paper trading/AI/API → social → broker/exchange connections → algo trading.
