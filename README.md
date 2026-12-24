# نماگر (Namagar)

پلتفرم تحلیل بازارهای مالی ایران: رمزارز، طلا و ارز در یک چارت. سند مرجع محصول: «مشخصات کامل محصول: پلتفرم تحلیل بازارهای مالی ایران» (Claude Doc).
طراحی محیط کار از الگوی ترمینال‌های حرفه‌ای چارت گرفته شده (نوار ابزار رسم چپ، واچ‌لیست راست، پوسته‌ی تیره/روشن)، با موتور چارت اختصاصی.

## Run

```bash
npm install
createdb namagar   # or: docker compose up -d db
echo "DATABASE_URL=postgres://localhost/namagar" > .env.local
DATABASE_URL=postgres://localhost/namagar npm run migrate
npm run dev        # http://localhost:3300
npm test
npm run ingest   # background job: fills the candle archive every 15 min
npm run alerts   # background job: evaluates alerts every 10 s
npm run tse-collect  # background job (Iranian server): order-book snapshots in the TSE session, daily board archive
npm run tse-backfill -- --days 500   # one-off (Iranian server): past days of every stock into the board archive
npm run tse-fundamentals  # background job (Iranian server): latest Codal statement of each stock, for the screener's fundamental metrics
npm run crypto-collect  # background job: futures liquidations and open-interest/funding snapshots (needs a route to Binance futures)
npm run backtest-worker  # background job: runs queued backtests in sandboxed worker threads
npm run paper    # background job: fills paper-trading orders, runs paper bots
npm run ideas    # background job: checks published ideas against later prices (target/stop/expired)
npm run role -- you@example.com admin   # give moderation rights
npm run content -- check     # validates content/articles/*.md and content/topics.json (headings, meta, links, wording)
npm run content -- load      # loads the topic map and the articles into the database as scheduled drafts (two a day)
npm run content -- status    # how many are written, scheduled and live; the alerts job publishes the due ones
npm run trade-service   # trading: exchange connections, orders, conditional orders, algos (needs TRADE_SERVICE_TOKEN + TRADE_MASTER_KEY)
```

## Deploy (Docker)

```bash
cp ~/path/IRANYekanXVF.ttf public/fonts/   # licensed font, not in git
DB_PASSWORD=... docker compose up -d db
DB_PASSWORD=... docker compose run --rm migrate
cp .env.example .env.production   # fill VAPID, PORTFOLIO_KEY, ZARINPAL_MERCHANT, PUBLIC_URL
DB_PASSWORD=... docker compose up -d web ingest alerts tse-collect tse-fundamentals crypto-collect backtest-worker paper ideas trade-service
```

Health and feed freshness: `GET /api/health`. Outside Iran, set `TSE_SAMPLE=1` in `.env.local` so the stock-market pages use the recorded data in `data/tse-sample`. Toman sources (Nobitex, Wallex, tgju, tsetmc) should be fetched from a server in Iran; tsetmc answers only Iranian IPs.

Dev test account (local DB only): see `docs/dev-seed.md`. Without `ZARINPAL_MERCHANT`, development uses a mock gateway (`/api/billing/mock`, disabled in production).

**`PORTFOLIO_KEY` encrypts every portfolio. Back it up outside the server: losing it makes all portfolios unreadable.**

## Layout

| Path | What |
|---|---|
| `lib/chart/engine.ts` | Own canvas chart engine: candles/HA/bars/line/area, volume, overlays, RSI/MACD panes, crosshair, pan/zoom, log scale, drawing tools |
| `lib/chart/indicators.ts` | Indicator math, tested against reference data |
| `lib/market/` | Swappable data layer: instruments, providers (Binance, Nobitex), fallback registry |
| `lib/fmt.ts` | Jalali/Gregorian, Persian/Latin digits, Tehran time, Persian text normalisation |
| `lib/server/` | Postgres pool, scrypt auth + DB sessions, CSRF/rate-limit helpers |
| `app/api/` | candles, quotes, auth, watchlist |
| `components/Workspace.tsx` | Chart workspace UI |
| `db/migrations/` | SQL migrations (`npm run migrate`) |
| `docs/` | Roadmap and architecture decisions |

Font: IRANYekanX variable (licensed, **not in git**: the repo is public). Copy `IRANYekanXVF.ttf` into `public/fonts/` before building. Axis `dots` = 2.

Interface icons: Iconly (licensed, **not in git**; its terms forbid redistributing the files). Copy `licensed/iconly.json` (icon name → SVG content on a 24 grid) before building; without it the site uses its own drawings from `components/icons.tsx`.
