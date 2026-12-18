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

## Phase 2 — Iranian stock market (first part built)
Data: public tsetmc.com and search.codal.ir JSON, fetched by the server (Iranian IP only), cached 20 s in session / 5 min outside. Recorded samples in `data/tse-sample` for development and tests.
- [x] Market watch `/market`: all stocks, sort/search/sector filter, buy/sell queues, breadth (up/down, queues, value, individual money flow)
- [x] Market map: squarified treemap by sector or symbol (size = traded value, colour = close change); sector money-flow table
- [x] Symbol board `/symbol/<insCode>`: prices, allowed range, 5-level order book with queue value, individual/institutional split, per-capita, buyer power, net money flow, 120-day money-flow history, Codal letters
- [x] Options `/options`: chain by underlying and expiry, implied volatility and Greeks (Black-Scholes, adjustable risk-free rate, thin contracts flagged), strategy builder with 8 presets, payoff at expiry and today, breakevens, max profit/loss, probability of profit; covered-call returns
- [x] Codal `/codal`: latest letters by symbol, category filter, links to the official letter and PDF
- [ ] Verify live on the Iranian server during a trading session (only recorded data tested so far)
- [ ] Order-book depth beyond 5 levels, trade-by-trade, order behaviour (large orders, sudden removal), queue speed: need intraday collection and storage
- [ ] Funds (NAV, bubble), major shareholders, block trades, IPO calendar, end-of-day report
- [ ] Fundamentals: structured statements and monthly activity from Codal (sandboxed parser), ratios, DCF/comparables, peer comparison, calendar, bonds/YTM, macro data
- [ ] Options: binomial model, IV smile/surface, margin per TSE formula (configurable), contract adjustments, futures, leveraged funds, saved strategies (encrypted like portfolio)
- [ ] TSE stocks in the screener and alerts
- [ ] Data contract for live/real-time TSE feed (spec §20)

## Phases 3–6
Scripting/backtest/paper trading/AI/API → social → broker/exchange connections → algo trading.
