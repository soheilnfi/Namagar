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
```

## Deploy (Docker)

```bash
cp ~/path/IRANYekanXVF.ttf public/fonts/   # licensed font, not in git
DB_PASSWORD=... docker compose up -d db
DB_PASSWORD=... docker compose run --rm migrate
DB_PASSWORD=... docker compose up -d web ingest
```

Health and feed freshness: `GET /api/health`. Toman sources (Nobitex, Wallex, tgju, tsetmc) should be fetched from a server in Iran; tsetmc answers only Iranian IPs.

Dev test account (local DB only): see `docs/dev-seed.md`.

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
