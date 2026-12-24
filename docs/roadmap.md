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

## Phase 2 — Iranian stock market
Data: public tsetmc.com and search.codal.ir JSON, fetched by the server (Iranian IP only), cached 20 s in session / 5 min outside. Recorded samples in `data/tse-sample` for development and tests.
- [x] Market watch `/market`: all stocks, sort/search/sector filter, buy/sell queues, breadth (up/down, queues, value, individual money flow); overall and sector indices with today's index curve
- [x] Market map: squarified treemap by sector or symbol (size = traded value, colour = close change); sector money-flow table
- [x] End-of-day report `/market/report`: summary sentence, top gainers/losers/value, money in/out by symbol and sector
- [x] Symbol board `/symbol/<insCode>`: prices, allowed range, 52-week range, sector P/E, 5-level order book with queue value, individual/institutional split, per-capita, buyer power, net money flow, 120-day money-flow history, major shareholders, Codal letters, alert button
- [x] Trade-by-trade (tsetmc publishes it per symbol) with large trades marked
- [x] Order behaviour: `npm run tse-collect` stores a 5-level snapshot of every traded stock every 30 s in session (7-day retention); the board shows queue volume over the day, queue speed, large orders and withdrawn volume (statistics only)
- [x] Funds and bonds `/funds`: NAV, bubble, fund type; bonds with maturity and coupon from the name, current yield, YTM where both are known, YTM calculator
- [x] Fundamentals (board tab): latest ن-۱۰ statements from Codal (income, balance sheet, cash flow; only the embedded JSON literal is parsed), key figures and ratios, monthly sales from ن-۳۰, two-stage DCF calculator, sector peers
- [x] Options: Black-Scholes and CRR binomial (European, and American for comparison), IV smile per expiry, short-option margin in the TSE formula shape with editable A/B/C, saved strategies (encrypted like portfolios)
- [x] Any TSE instrument is addressable as `TSE_<insCode>` (chart, watchlist, portfolio, alerts); screener covers every traded stock (P/E, traded value, individual money flow, buyer power, queue); alerts for buy/sell queue and money flow
- [x] TSE charts back-adjusted for dividends and capital increases (tsetmc adjustment list); capital-increase history on the board
- [ ] Verify live during a trading session on Namagar's own Iranian server (not chosen yet; only recorded data tested so far — trade-by-trade especially, which was empty in the recording)
- [ ] Not available from public sources: order-book depth beyond 5 levels, block-trade feed, IPO calendar, option contract adjustments, futures, macro series — need a data contract or another provider
- [ ] General-meeting calendar and dividends from Codal (ن-۵۰/ن-۵۲): the search filter by letter type could not be confirmed; needs the new server to explore
- [ ] Fund type is guessed from the name; bond coupons/maturities not in the name need the prospectus (ifb.ir) — another source
- [ ] Data contract for live/real-time TSE feed (spec §20)

## Phase 3 — tools for professionals (built)
- [x] Namagar Script: own language (lexer, parser, tree-walking interpreter; user code is never evaluated by the host), Persian keywords, 50+ built-ins, `security()` without look-ahead, editor with highlighting, autocomplete, live errors, versions, examples and reference
- [x] Pine-style converter for the common subset, with a warning per dropped line
- [x] Backtester: next-bar fills, TSE rules (fees, ±5% range, queues, T+2, whole shares, no short), crypto leverage/funding/liquidation, stats, buy-and-hold, USD-adjusted equity
- [x] Optimisation with out-of-sample split, walk-forward, Monte Carlo, multi-symbol portfolio, overfitting warnings; jobs run in a separate worker with a queue, worker threads, memory/time limits
- [x] Paper trading: accounts in IRT/USDT, market/limit orders under each market's rules, bots that run scripts, contests with a leaderboard
- [x] Public API with keys (hashed, scoped, IP allow-list, per-key rate limit, usage), signed webhooks as an alert channel, developers page
- [x] AI assistant (switchable OpenAI-compatible provider): Q&A over read-only tools, text→script with parser check and one repair, code explanation, Codal summary, daily summary; quota, no advice, anonymous 10% samples kept 30 days
- [ ] Connect a real model (hosted key, or a GPU server for an open model) — needs a decision and budget
- [ ] TSE data over the API — needs a redistribution licence (`API_TSE_ENABLED`)

## Phase 4 — network (built)
- [x] Published ideas: chart with the author's drawings, direction, target/stop, timeframe, horizon; entry is the server price at publish; target/stop immutable; text edits keep every revision; dated follow-ups
- [x] Automatic outcome tracking (target / stop / expired, conservative on same-bar touches) by the `ideas` job; analyst record counts deleted ideas too
- [x] Likes, comments (one level of replies), saves, follow users and symbols, block; feeds: popular, latest, following, saved, per symbol and market; symbol discussion room
- [x] Profiles with handle, bio, verified badge, accuracy stats; analyst ranking by Wilson lower bound of hit rate (min 5 resolved), not followers
- [x] Moderation: automatic filter (channel invitations, phone numbers, promised profit → blocked; buy/sell instructions, outside links → review), new-account limits, coordinated-promotion flag, look-alike handle guard, user reports with priority, moderation queue, append-only mod log, mute/ban
- [x] Script marketplace: open (copyable) or run-only (code never leaves the server) listings; server-side preview, backtest and paper bots for run-only scripts; installs, likes, comments
- [x] Learning: glossary, starter articles, staff article editor, article comments
- [ ] Paid listings, teacher courses, paid analyst subscriptions — need seller payouts, contracts and tax handling (`MARKET_PAID_ENABLED`)
- [ ] Private messages and groups, live streaming, news aggregation and economic calendar — not built (cost, moderation load, data licences)
- [ ] Image uploads in ideas — needs the separate content domain and image re-encoding service
- [ ] Legal review of the advice boundary and a human moderator rota (spec §21 phase 4 gate)

## Phase 5 — trading (built, real exchanges behind flags)
- [x] Two-step login (TOTP, authenticator apps), required for trading; also asked at login once enabled; each code works once
- [x] Separate trade service (`npm run trade-service`): the only process with the master key; signed, replay-proof calls from the web app; no public port
- [x] Envelope encryption of exchange credentials (per-credential data key wrapped by the master key, bound to the connection); keys never shown again
- [x] Trading session: opened with a fresh code, 15 minutes, tied to the IP; new-IP notification
- [x] Adapters: sandbox (live prices, virtual money), Nobitex (written, OFF until tested from Iran: `TRADE_NOBITEX_ENABLED`), TSE broker (interface only, needs a broker contract)
- [x] Read-only connections (balances) and trading connections; market and limit orders, day/GTC/date validity, idempotent client ids
- [x] Pre-trade risk: per-order cap, second code above a threshold, ±10% price band, sell-only mode, automatic 30-minute lock after repeated rejections, operator-wide halt
- [x] Conditional orders held by the platform: stop, take-profit, trailing stop, OCO pairs
- [x] Kill switch (works with just a login): cancels every open and conditional order and stops automation
- [x] Append-only trade audit log with origin (user / conditional / algo / copy / system) and IP
- [x] White label: name, tagline, colour, logo, icon, operator and support line, hidden sections — all from env, one deployment per partner
- [ ] Real broker/exchange connections in production: contracts, the Iranian server, testing with small real amounts, legal review
- [ ] Key management in a KMS/HSM instead of an env var

## Phase 6 — automation (built, real money behind flags)
- [x] Algorithmic trading: own or marketplace strategies run on closed bars on a trading connection, frozen code snapshot, same risk checks, daily loss limit stops all automation (`ALGO_LIVE_ENABLED` for real money)
- [x] Copy trading: leaders opt in, followers mirror fills at a ratio through their own risk checks (`COPY_TRADING_ENABLED` for real money — needs a licence)
- [x] Desktop: installable PWA (no native or Electron app: decided against)
- [ ] Leader track records and fees for copy trading

## Completing the spec — charting (§2–4)
- [x] 15 chart types: candles, hollow, bars, line, step line, area, baseline, high-low, Heikin Ashi, columns, Renko, Kagi, line break, point & figure, range bars
- [x] 66 indicators with editable parameters, grouped picker, per-indicator show/hide, saved indicator templates
- [x] Iran-specific studies for TSE: retail buyer power and retail money flow (daily individual/institutional history)
- [x] ~27 drawing tools: lines/rays/channels, Fibonacci retracement/extension/fan, pitchfork, Gann fan/box, XABCD/ABCD, Elliott 0–5 and ABC, long/short position with risk/reward, ruler, text, price label, shapes, free path; select, drag handles, colour, dash, lock, delete, undo, magnet
- [x] Price, percent, indexed and log scales; compare up to 5 symbols; formula symbols (`=BTCUSDT/ETHUSDT`, safe parser); volume profile
- [x] Pattern detection with a confidence value and this symbol's own hit rate: candle patterns, double top/bottom, head and shoulders, RSI divergence, support/resistance zones, automatic trendlines
- [x] Event markers: dividends and capital increases (tsetmc adjustments), Codal letters, the user's own fills
- [x] Replay with practice trades (results saved), multi-chart page (1–16 charts, symbol/timeframe/crosshair sync, saved layouts)
- [x] Several named watchlists with notes, colour flags, sorting, CSV import/export; share link (unguessable id), PNG export, keyboard shortcuts

## Completing the spec — account (§13–15)
- [x] Sign-in with SMS code for verified mobile numbers (Kavenegar, `KAVENEGAR_API_KEY`); 2FA still applies; no account enumeration
- [x] 2FA backup codes (10, single use, hashed), accepted at login and for account actions
- [x] Active sessions with device/IP/last seen, sign out one or all others; security log
- [x] Password and name change, data export (JSON), account deletion (personal data removed, payment records kept anonymised)
- [x] Discount codes (percent, plans, minimum period, total and per-user limits, dates) applied server-side at checkout
- [x] Referral links (`/r/<code>`): free days for the referrer on a referee's first payment (rules editable at runtime)
- [x] Organisation accounts: seats, invites, roles, one subscription for all members

## Completing the spec — admin panel (§19), fully runtime-editable
Panel at `/admin` (staff roles only; 2FA required; same-origin writes; every change in the append-only `admin_log`).
Roles: admin (everything), support (users read, tickets, FAQ, health), finance (dashboard, finance, plans), content (pages, banners, FAQ).
- [x] Business dashboard: revenue today/month/30 d, MRR, ARPU, users and DAU/WAU/MAU, conversion, churn, daily signups and revenue, subscribers per plan, pending work
- [x] Users: search/filter/CSV, profile with payments, sessions, security events, tickets; role, ban, grant days of any plan, cancel plan, sign out everywhere, reset 2FA, verify badge, in-app message, internal notes
- [x] Plans and prices in the database (`plans` table, seeded once from code): price, all limits, perks, buyable/visible, order; sale periods and their discounts; VAT; gateway switch
- [x] Discount codes with usage, discount given and revenue per code
- [x] Symbols: rename, decimals, source order, timeframes, hide; add new symbols on any supported provider; live source test
- [x] Market rules: TSE hours, trading days, holidays
- [x] Feature flags for every section (menu, page and API), maintenance mode (read-only or closed) with admin/login/status always reachable
- [x] Banners with audience (guests, users, free, paid) and schedule; static pages (`/p/<slug>`, footer links); FAQ
- [x] Support tickets: user page `/support` (FAQ search, tickets, rating); staff queue with SLA flag, priority, assignment, internal notes, canned replies
- [x] Data health: provider success rate and latency, worker heartbeats, candle freshness per symbol, database and process stats
- [x] Finance: payment list with filters, monthly revenue by plan, sales by plan/period, CSV for Excel, manual refund record
- [x] Public status page `/status` with incidents

## Completing the spec — alerts (§8)
- [x] Price: crossing, entering a range, daily %, TSE limit up/down; ratios and spreads of assets as formula symbols (`=SEKKEH/GERAM18`)
- [x] Technical: any library indicator against a value or against price (crossing or above/below, chosen timeframe, once per bar); touching a trend line drawn on the chart (⏰ on the selected line); candle patterns; alerts from your own scripts (`alert()` on the last bar)
- [x] Board: buy/sell queue, individual money in/out, abnormal volume (× 20-day average)
- [x] Events: new Codal letters (optional keyword filter), option expiry in N days
- [x] Cross-market: gold bubble, price spread between two sources of one symbol, Binance funding rate
- [x] Portfolio: total profit/loss %, loss on one holding, overweight holding
- [x] Management: groups, pause/resume, duplicate, custom message with `{name} {symbol} {price} {value} {change} {time} {detail}`, quiet hours (Tehran time; only in-app then), amounts hidden from SMS/messengers unless the user opts in
- [x] Channels: in-app, browser push, webhook, email (verified address; minimal SMTP client), Telegram and Bale bots (one-time `/start` code), Eitaa (user's own eitaayar token, verified by a code), SMS and voice call (verified phone); daily caps per channel set in the admin panel; every send logged in `alert_deliveries`
- [ ] Needs keys from the owner: SMTP account, Telegram and Bale bot tokens, Kavenegar (SMS and TTS call)
- [ ] Halted / reopened symbol alert: waits for a reliable halt flag in the TSE feed

## Completing the spec — screener (§6)
- [x] Code filters in a closed expression language (parsed, never executed as code; size, node and depth caps): product metric names and the common tsetmc filter style (`(pl)>(py)`, `ct.Buy_I_Volume`, `pd1`/`qd1`…); combined with the visual builder
- [x] Historical run on daily candles for any past day, with forward returns, average and win rate (board data for past days is not archived, so those conditions do not hold there)
- [x] Preset library by category (money inflow, breakout, value, trend, options, crypto)
- [x] Sharing: private link or public library with description (plain text), category, copy, 1–5 rating and comments; search and sort in the library
- [x] Alert when a symbol enters or leaves a saved filter's result (live screeners capped per plan)
- [x] Export: CSV for Excel, new watchlist from the result
- [ ] tsetmc history arrays (`[ih]`, `[cs]`) in code filters: needs per-symbol daily history for the whole market

## Completing the spec — portfolio and journal (§11)
- [x] Transaction kinds: buy, sell, cash dividend (paid or pending), bonus shares / capital increase, manual assets (deposit, property, physical coin) with manual valuation; fee and tax
- [x] Average-cost or FIFO cost basis; realized, unrealized and dividend income; totals in toman, dollar or grams of 18k gold
- [x] Time-weighted and money-weighted (XIRR) returns, value curve, monthly/annual table; benchmarks: dollar, 18k gold, bitcoin, TSE overall index (when its history is reachable), inflation and fixed-income funds (rates set in the admin panel)
- [x] Risk: max drawdown, volatility, 1-day 95% VaR, beta, correlation matrix, concentration (HHI); market and sector allocation
- [x] Planning: target weights with rebalance trades, what-if simulation
- [x] Journal per trade (strategy, tags, reason, note, chart link); behaviour stats from closed round trips (win rate, profit factor, by strategy, tag, weekday, hour and holding time)
- [x] Broker/exchange CSV import with preview, Jalali dates, Persian/English headers, rial→toman pairs, duplicate and oversell checks; manual symbol mapping
- [x] Full export asks for the password again; public percentage-only view by link or on the profile (off by default, revocable)
- [ ] Automatic sync with brokers/exchanges and receipt scanning: need broker APIs (§13) and OCR

## Completing the spec — website, symbol pages, social, news and trading extras (§12, §14, §16)
- Public website (route group `app/(site)`): animated hero, dark and light bands with scroll reveal, mega menu, floating call-to-action; company pages (about, business, brokers, education, advertising, partners, careers, media kit, accessibility, downloads, widgets, help, blog). Contact forms go to `leads` (rate-limited per IP, hidden bot field) and are handled in the admin panel under «درخواست‌های سایت». Job openings are edited in admin settings.
- Symbol pages `/symbols/SYM` with overview, ideas, news, technicals (oscillators and moving averages with a gauge), seasonals and a live chat room; round symbol icons (coins, flags, gold medallions) everywhere; full-screen search with tabs and market filters; icon side rail (watchlist, alerts, movers, calendar, news, notifications, messages, apps).
- Widgets (`/embed/*`, cookie-free, framed only on allowed domains), reshares, direct messages with anti-spam rules, symbol chat rooms.
- News: RSS feeds from admin settings, fetched every 15 minutes by the alerts worker, tagged with symbols (curated keywords and Tehran tickers). Economic calendar edited in admin.
- Messenger bots answer price, chart link and help; nothing account-related.
- Persian only: the product is single-language and has no native mobile or desktop app (owner's decision); the web app installs as a PWA.
- Data-based extras: similar symbols (correlation of daily returns), unusual activity on the last bar (volume, move, gap, range), and a journal coach built from the person's own closed trades.
- Trading: fee preview in the ticket, baskets (2–10 orders, one code confirms the large ones), time-sliced orders (TWAP; every slice passes the automation risk checks and the kill switch cancels them), position, limit-order and stop/take lines on the chart, and a «سفارش» button on a horizontal line that opens the ticket with that price.
- Needs the operator: feed URLs, bot tokens (`TELEGRAM_BOT_TOKEN`, `BALE_BOT_TOKEN`, names), `PUBLIC_URL` for bot links, `NOBITEX_FEE` if the estimate differs.

## Beyond the spec — analysis tools traders asked for (built December 2026, not launched)
- [x] Daily board archive `tse_daily` (migration 027): `tse-collect` stores every traded stock's day (prices, volume, individual/institutional split, queue, three book levels) every five minutes of the session and once after the close; `npm run tse-backfill` fills past days from tsetmc history (from an Iranian server). Historical screener runs now test the whole archived board of that day, not just the curated symbols.
- [x] Crypto futures statistics (`/tools/derivatives`, chart studies under "جریان سفارش و بازار آتی"): open interest, funding, long/short ratios, taker buy/sell, liquidations. `npm run crypto-collect` records the liquidation stream and five-minute snapshots (migration 028); the exchange only serves about 30 days of history, so the archive is what makes longer history possible. Needs a route to Binance futures (`BINANCE_FAPI`, `BINANCE_FWS`) from Iran.
- [x] Order flow (`/tools/orderflow`): footprint built from finer klines with taker-buy volume (one-second klines up to the five-minute chart, an estimate above that and labelled so), delta and CVD (also as chart studies), depth curve with the largest resting orders, order-book heat map built from snapshots while someone watches (in memory, last hour).
- [x] Chart: volume profile per session and market profile (TPO) with point of control, value area and initial balance; sessions follow the Tehran calendar (day, Saturday week, Jalali month by bar length). Market-structure overlay: BOS/CHoCH, order blocks, fair value gaps, liquidity sweeps (fixed rules in `lib/chart/smc.ts`).
- [x] Multi-timeframe table in the chart's side panel; position-size calculator (`/tools/position`, and from a long/short drawing on the chart) with fees, leverage, lot size and break-even.
- [x] Market breadth (`/tools/breadth`: advance/decline line, McClellan, share above the 20-day average, 60-day highs and lows, queues, individual money), relative rotation (`/tools/rotation`: Tehran sectors against the whole archived market, main assets against a chosen benchmark), intermarket (`/tools/intermarket`: correlation matrix and indexed performance). Breadth and sector rotation need history: they show how many archived days they have and stay empty until there are enough (40 well-covered days for the default rotation preset).
- [x] Crypto market map (`/tools/crypto-map`): the 80 most traded USDT pairs, sized by 24-hour value traded (the exchange publishes no market cap) and coloured by change. Tokenised stocks listed as `<ticker>B` are dropped by a hand-kept list of real coins ending in B (`lib/market/cryptoMap.ts`).
- [x] Fundamental screener metrics for Tehran stocks: P/B, P/S, ROE, ROA, net, operating and gross margin, debt to equity, statement age. `npm run tse-fundamentals` stores each stock's latest Codal statement (migration 029); historical runs only use a statement already published on that day. Banks and insurers file other forms and have no metrics.
- [x] Options: implied-volatility surface (strike by expiry, from the out-of-the-money contract) with at-the-money and skew rows.
- [x] Commodity and energy series from tgju: Brent, US natural gas, naphtha, coking coal, aluminium (new market `commodity`). Copper, zinc, lead, nickel, tin and WTI answered HTTP 500 at the source and are not added.
- [ ] Needs a source or a contract, nothing built: holding-company NAV discount (Codal portfolio reports: no parser, no samples), macro series (inflation, liquidity, policy rate: no data API found), commodity exchange (IME) and energy exchange, on-chain metrics (free sources are non-commercial licences), live Tehran feed, full market depth, futures, block trades.
- [ ] Not verified on real exchange data: everything Tehran-side ran on recorded samples (one live day of 120 stocks plus one backfilled stock). Run `tse-backfill` on the Iranian server before launch.
- [ ] No liquidations were stored during development (none arrived in the test windows); the collector's parsing is covered by tests only.

## Admin panel: everything an operator changes without a deploy (built December 2026, not launched)

- [x] Subscriptions and organisations (`#subscriptions`): list with filters and CSV, extend, change plan, set expiry, cancel; organisation seats, plan and expiry.
- [x] Broadcast (`#broadcast`): one in-app notice to a segment (everyone, free, paying, one plan, recent sign-ups, staff), with a recipient count before sending and a history (migration 030).
- [x] User content and marketplace (`#community`): listings, ideas and comments with hide and unhide, paper-trading contests. Reports stay in `/mod`.
- [x] API and connections (`#integrations`): developer keys and webhooks (revoke, delete), exchange connections (read-only), the trading halt switch, assistant usage, push subscriptions.
- [x] Staff and roles (`#staff`): roles are editable and custom roles can be added (`lib/admin/roles.ts`, stored in `app_settings.roles`). `admin` and `user` are fixed, the `staff` area is never delegated, the last admin cannot be demoted, and changing a person's role needs the `staff` area.
- [x] Menus (`#menu`): rename, hide and reorder the app and website menus, a few custom site-relative links (`lib/shell/nav.ts`). Feature flags still win.
- [x] More settings: site name and texts, SEO defaults and a whole-site noindex switch, footer links, analysis-tool limits (clamped on the server against the exchange's rate limits), default watchlist.
- [ ] Still in code: per-page title suffix, landing and company page texts, default menu addresses and icons, white-label values in `lib/brand.ts`, per-route rate limits.
- [x] Technicals gauge: timeframe picker (1 minute to monthly) on the chart's side card and on the symbol page's technicals tab.

## Content programme — articles for search and AI answers
- Topic map: 200 articles in 13 clusters (one pillar each), `content/topics.json`, shown in admin under «مقاله‌ها و نقشه‌ی محتوا». There is no search-volume source for Persian queries here; topics are ranked by evidence that can be shown (search-engine suggestions, related searches, who holds the first page), and the map says so. Topic number = publishing order: pillars first, then by demand with the clusters taking turns.
- Articles are Markdown files in `content/articles/<slug>.md` (a small subset, parsed to a tree and rendered as React elements; no HTML path). `npm run content -- check` enforces one H1, heading order, meta lengths, a direct answer under the H1, FAQ, internal and product links, Persian digits and the no-advice wording; `npm run content -- load` stores them as scheduled drafts, two a day at 09:00 and 17:00 Tehran from 2026-12-25 (100 days). The alerts job publishes the due ones every minute and refuses stubs; nothing is public before its time.
- Admin (content role): list with status, slot, category, keyword and length, search and filters, preview exactly as rendered, edit, reschedule, publish now, unpublish; every change in `admin_log`.
- Public: `/learn/<slug>` (the one canonical address), category and tag pages, paginated index; `sitemap.xml`, `robots.txt` (search engines and named AI crawlers allowed; admin, API and account pages kept out), `feed.xml`, `llms.txt`, `llms-full.txt` and `/learn/<slug>.md`; JSON-LD (Article, BreadcrumbList, FAQPage, Organization, WebSite); Open Graph and Twitter cards with a generated 1200×630 cover; share links without third-party scripts; figures are inline SVG from a closed list.
- Needs the operator: `PUBLIC_URL` set to the production domain (canonical links, sitemap and feeds are built from it), Search Console and Bing Webmaster verification and sitemap submission, the alerts job running on the server, `node jobs/content.mjs load` once after deploy, and the licensed font on the server (covers are drawn with it).
