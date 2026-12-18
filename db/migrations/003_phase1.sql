-- Phase 1: alerts, notifications, portfolio, subscriptions and payments.

CREATE TABLE IF NOT EXISTS alerts (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  -- cross_above | cross_below | pct_up | pct_down | bubble_above | bubble_below
  kind TEXT NOT NULL,
  value NUMERIC NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  repeat BOOLEAN NOT NULL DEFAULT false,
  cooldown_sec INT NOT NULL DEFAULT 3600,
  expires_at TIMESTAMPTZ,
  channels TEXT[] NOT NULL DEFAULT '{inapp}',
  active BOOLEAN NOT NULL DEFAULT true,
  last_price NUMERIC,           -- last seen price, to detect crossings
  last_fired_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alerts_active ON alerts(symbol) WHERE active;
CREATE INDEX IF NOT EXISTS alerts_user ON alerts(user_id);

CREATE TABLE IF NOT EXISTS alert_events (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alert_id BIGINT REFERENCES alerts(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  price NUMERIC,
  read BOOLEAN NOT NULL DEFAULT false,
  delivered JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alert_events_user ON alert_events(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Portfolio: unguessable ids; transaction details encrypted at rest (AES-256-GCM, app key).
CREATE TABLE IF NOT EXISTS portfolios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name_enc BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS portfolios_user ON portfolios(user_id);
CREATE TABLE IF NOT EXISTS portfolio_tx (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id UUID NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  payload BYTEA NOT NULL,       -- encrypted JSON: symbol, side, qty, price, fee, at, note
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS portfolio_tx_p ON portfolio_tx(portfolio_id);

-- Subscriptions. Plan limits live in code (lib/billing/plans.ts); the server enforces them.
CREATE TABLE IF NOT EXISTS subscriptions (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  months INT NOT NULL,
  amount_rial BIGINT NOT NULL,
  gateway TEXT NOT NULL,
  authority TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | paid | failed
  ref_id TEXT,
  card_pan TEXT,                           -- masked by the gateway
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS payments_user ON payments(user_id, created_at DESC);
