# Roadmap (from spec §21)

## Phase 0 — foundation (in progress)
- [x] Next.js app, RTL, Jalali, Persian digits, IRANYekanX (dots 2)
- [x] Swappable data layer: Binance (global crypto, gold via PAXG), Nobitex (toman prices)
- [x] Own chart engine: 5 chart types, volume, SMA/EMA/BB, RSI/MACD, 6 drawing tools, log scale, dark/light
- [x] Account (email), sessions, server-synced watchlist
- [ ] Persist candles to Postgres/Timescale + background ingest
- [ ] WebSocket live prices (replace 10 s polling)
- [ ] More data: TSE end-of-day, global FX, Iranian gold coin and gold gram
- [ ] Save chart layouts and drawings per account
- [ ] Mobile layout polish, PWA
- [ ] CI, Docker image, deploy target, monitoring of feed freshness
Exit: smooth chart with correct data on mobile and desktop.

## Phase 1 — usable product
Gold/crypto tools (bubble, spreads, ratios), alerts, visual screener, manual portfolio, subscription and payment. Exit: first paying users + independent pen test.

## Phases 2–6
TSE live + order book reading + fundamentals + options → scripting/backtest/paper trading/AI/API → social → broker/exchange connections → algo trading.
