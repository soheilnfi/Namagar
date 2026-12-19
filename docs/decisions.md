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
11. **tgju is an unofficial source.** Its public JSON is used for coin, gold gram and free-market currency end-of-day bars until a licensed feed is signed (spec §20). It is listed as a replaceable provider; swap it by changing `sources` in `lib/market/instruments.ts`.
12. **End-of-day instruments declare `timeframes: ["1D","1W"]`**; the UI disables the rest and the live hub polls them every 5 min.
13. **Background jobs are bundled with esbuild** (`npm run build:jobs` → `dist/*.mjs`) so the production image runs them with plain Node.
14. **Plan limits are checked inside the INSERT** (`... WHERE (SELECT count(*) ...) < limit`), so parallel requests cannot pass a cap.
15. **Payments**: price from `lib/billing/plans.ts` on the server; callback ignores the browser's Status for success and verifies with Zarinpal using the stored amount; `UPDATE ... WHERE status='pending'` applies a payment once. No auto-renewal (spec §15).
16. **Portfolio encryption**: AES-256-GCM, key `PORTFOLIO_KEY`, AAD binds each ciphertext to its row id so rows can't be swapped. Amounts are computed in the app after decryption.
17. **Push endpoints are restricted to known push services**, because the server POSTs to them (SSRF guard). Webhooks are not offered yet.
18. **TSE data from public tsetmc/Codal JSON** for now, read by the server only (they answer Iranian IPs only) and cached, so users never hit the source directly. A data contract replaces this before charging for TSE features (spec §20). Recorded responses in `data/tse-sample` serve development (`TSE_SAMPLE=1`, ignored in production) and tests.
19. **Bulk market tables are rate-limited** per user and, more strictly, per IP (spec §4: cheapest target for scraping).
20. **Money-flow labels are statistics** ("buyer power", "net individual money"), shown with their formula; no wording that implies manipulation by a person or group (spec §4).
21. **Option figures**: Black-Scholes (European, TSE style) with a user-set risk-free rate (default 30%); IV by bisection; contracts with no trades and no two-sided quote are flagged and left out of the median IV. Annualized covered-call return is simple, not compounded. Strategy probabilities are lognormal estimates and say so.
22. **Every TSE instrument is a symbol** (`TSE_<insCode>`), resolved on demand in `findInstrument`; names come from the latest market snapshot. The curated list keeps friendly symbols (FOOLAD …) and wins for its own codes.
23. **Codal statements**: report pages embed `var datasource = {...}`. We take that one literal (size-capped), `JSON.parse` it and read cells by row/column; no HTML or script from Codal is ever evaluated or rendered. Ratios annualise the period linearly and say so.
24. **Bond yields only where the terms are stated**: YTM needs maturity and coupon; we read them from the instrument name and compute nothing when either is missing (government مرابحه names carry no coupon). Current yield needs only the coupon.
25. **Order-behaviour figures are arithmetic on public snapshots** (large order = added volume ≥ 5× the previous snapshot's median level; withdrawn = first-level drop beyond traded volume). The UI says they describe the book, not who placed orders.
26. **Margin is the TSE rule's shape with editable coefficients** (A, B, C are set per underlying by the exchange); shown as an estimate to check with the broker.
27. **TSE charts are back-adjusted** by tsetmc's adjustment list (factor adjusted/raw for every bar before each event, volume scaled inversely), as Iranian charting tools do by default. If the list is unreachable the chart shows unadjusted bars rather than failing.
28. **Own script language, interpreted** (not JS in a sandbox): the host never evaluates user text, every loop is bounded (step counter, bar/plot/window caps), state is per call site. A Pine-like syntax keeps the learning curve short; the converter covers the common subset and says what it dropped.
29. **Backtests fill at the next bar's open** and apply the target market's own rules; results carry warnings instead of hiding weak statistics (few trades, profit from one trade, out-of-sample decay, edge-of-grid optimum).
30. **Backtests run outside the web process**: a queue table claimed with `FOR UPDATE SKIP LOCKED`, each job in a worker thread with a memory cap, a timeout and an empty environment; market data is fetched by the parent and passed in.
31. **API keys are stored as SHA-256 hashes** and shown once; scopes separate market data from account data. TSE data stays off the API until there is a licence.
32. **Webhooks only to public HTTPS**: DNS is resolved and private ranges refused at save and again at send time; redirects are not followed; bodies are HMAC-signed with a timestamp.
33. **The AI assistant has no write tools at all**; numbers come from tool calls, tool text is data, advice/prediction questions get a fixed notice. The provider is any OpenAI-compatible endpoint so a self-hosted model can replace a hosted one by configuration.
34. **An idea's record cannot be rewritten**: entry comes from the server at publish; direction, target and stop are fixed; edits keep revisions; author deletes hide but still count; a bar touching both levels counts as a stop.
35. **Ranking by measured accuracy**: Wilson lower bound of the hit rate over a year with at least 5 resolved ideas, so a lucky 2-for-2 does not top the table.
36. **The content filter is explainable, not clever**: a short list of patterns blocks what is never allowed and routes borderline text to humans; it never silently shadow-bans.
37. **Run-only marketplace scripts are decrypted only on the server** (preview endpoint, backtest worker, paper bots); not even moderators get the code over HTTP.
38. **User text is rendered as React elements only** (no HTML injection path); links get nofollow/ugc.
39. **Trading lives in its own process**: the web app never holds the master key or decrypted exchange keys; it sends signed requests (HMAC, 30 s window, single use) to a service with no public port.
40. **Stopping is easier than starting**: the kill switch needs only a login; placing orders, connecting and changing limits need a two-step trading session.
41. **Automation obeys the same rules as a person**, plus a daily loss limit; a conditional, algo bar or copied fill is claimed in the database before acting so it can never fire twice.
42. **Real money is opt-in per capability** (`TRADE_NOBITEX_ENABLED`, `ALGO_LIVE_ENABLED`, `COPY_TRADING_ENABLED`); everything runs end-to-end on the sandbox first.
43. **Algorithms run a frozen copy of the code**, re-encrypted by the trade service; editing the script does not change a running algorithm.
44. **White label is configuration, not a fork**: one deployment per partner with env-driven branding; Namagar's analysis disclaimer always stays.
