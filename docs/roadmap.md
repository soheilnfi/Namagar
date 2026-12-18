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

## Phase 1 — usable product (built, not launched)
- [x] Gold tools: coin/gold bubble, intrinsic value, hidden dollar, bubble history, gold/silver, BTC/gold and coin/USD ratios
- [x] Crypto tools: tether across Iranian exchanges (robust median, outlier drop) vs free USD; BTC/ETH spread vs global after fees
- [x] Alerts: price cross, daily %, coin bubble; one-shot/repeat, cooldown, expiry; in-app inbox + browser push; worker `npm run alerts`
- [x] Visual screener: 12 metrics, nested AND/OR (3 levels), market filter, presets, saved filters, server-side
- [x] Portfolio: multi-portfolio, average cost, realized/unrealized P&L, value in toman/USD/gold grams, journal note, CSV export; AES-256-GCM at rest; delete needs password
- [x] Plans (free/basic/pro/premium) enforced on the server; Zarinpal checkout with server verification, single application, pro-rata upgrade
- [ ] Owner: real prices, business registration, e-namad, Zarinpal merchant id (spec §20)
- [ ] SMS/OTP login, email/Bale/Eitaa alert channels (need providers)
- [ ] Independent penetration test
Exit: first paying users + independent pen test.

## Phases 2–6
TSE live + order book reading + fundamentals + options → scripting/backtest/paper trading/AI/API → social → broker/exchange connections → algo trading.
