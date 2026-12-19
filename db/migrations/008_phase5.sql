-- Phase 5: two-step login (TOTP), exchange/broker connections, orders, platform-side conditional orders.
-- The trade_* tables are read and written only by the trade service (scripts/trade-service.mts);
-- in production give it its own database role and, ideally, its own database (TRADE_DATABASE_URL).

ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret BYTEA;          -- sealed, aad totp:<user id>
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;       -- replay guard: a code works once

-- short trading sessions opened with a TOTP code
CREATE TABLE IF NOT EXISTS trade_unlocks (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trade_connections (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  adapter TEXT NOT NULL,                   -- sandbox | nobitex | tse-broker | ...
  label TEXT NOT NULL,
  level TEXT NOT NULL,                     -- read | trade
  cred BYTEA NOT NULL,                     -- envelope-encrypted with the trade master key
  hint TEXT NOT NULL DEFAULT '',           -- last 4 characters, for the user to recognise the key
  status TEXT NOT NULL DEFAULT 'ok',       -- ok | error | revoked
  last_error TEXT,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trade_connections_user ON trade_connections(user_id);

CREATE TABLE IF NOT EXISTS trade_settings (
  user_id BIGINT PRIMARY KEY,
  max_order JSONB NOT NULL DEFAULT '{"IRT": 500000000, "USDT": 5000}',      -- per quote currency
  confirm_above JSONB NOT NULL DEFAULT '{"IRT": 100000000, "USDT": 1000}',  -- second code above this value
  daily_loss JSONB NOT NULL DEFAULT '{"IRT": 50000000, "USDT": 500}',       -- automation stops past this realised loss
  sell_only BOOLEAN NOT NULL DEFAULT false,
  automation_halted BOOLEAN NOT NULL DEFAULT false,
  locked_until TIMESTAMPTZ,
  lock_reason TEXT,
  known_ips TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trade_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL,
  connection_id BIGINT NOT NULL REFERENCES trade_connections(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,                 -- idempotency key from the caller
  symbol TEXT NOT NULL,
  side TEXT NOT NULL,                      -- buy | sell
  type TEXT NOT NULL,                      -- market | limit
  qty NUMERIC NOT NULL,
  price NUMERIC,
  tif TEXT NOT NULL DEFAULT 'gtc',         -- day | gtc | date
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | open | partial | filled | canceled | rejected | error
  exchange_id TEXT,
  filled_qty NUMERIC NOT NULL DEFAULT 0,
  avg_price NUMERIC,
  fee NUMERIC NOT NULL DEFAULT 0,
  origin TEXT NOT NULL,                    -- user | conditional:<id> | alert:<id> | algo:<id> | copy:<id>
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_id)
);
CREATE INDEX IF NOT EXISTS trade_orders_user ON trade_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trade_orders_live ON trade_orders(connection_id) WHERE status IN ('pending','open','partial');

CREATE TABLE IF NOT EXISTS trade_conditionals (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  connection_id BIGINT NOT NULL REFERENCES trade_connections(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  kind TEXT NOT NULL,                      -- stop | take | trailing
  side TEXT NOT NULL,
  qty NUMERIC NOT NULL,
  trigger_price NUMERIC,
  trail_pct NUMERIC,
  extreme NUMERIC,                         -- best price seen, for trailing stops
  limit_price NUMERIC,                     -- null: market order when triggered
  oco_group TEXT,                          -- one-cancels-other: siblings are cancelled when one fires
  status TEXT NOT NULL DEFAULT 'active',   -- active | triggered | canceled | failed
  order_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  triggered_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS trade_conditionals_active ON trade_conditionals(symbol) WHERE status = 'active';

-- Sandbox exchange: lets the whole flow run against live prices without real money.
CREATE TABLE IF NOT EXISTS trade_sandbox_balances (
  connection_id BIGINT NOT NULL REFERENCES trade_connections(id) ON DELETE CASCADE,
  asset TEXT NOT NULL,
  free NUMERIC NOT NULL DEFAULT 0,
  locked NUMERIC NOT NULL DEFAULT 0,
  PRIMARY KEY (connection_id, asset)
);

-- Append-only audit trail of every trading action and its origin.
CREATE TABLE IF NOT EXISTS trade_events (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT,
  connection_id BIGINT,
  kind TEXT NOT NULL,
  detail JSONB NOT NULL DEFAULT '{}',
  origin TEXT NOT NULL DEFAULT 'user',
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trade_events_user ON trade_events(user_id, id DESC);
CREATE OR REPLACE FUNCTION trade_events_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'trade_events is append-only'; END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trade_events_no_change ON trade_events;
CREATE TRIGGER trade_events_no_change BEFORE UPDATE OR DELETE ON trade_events FOR EACH ROW EXECUTE FUNCTION trade_events_immutable();

-- Global switches (operator kill switch).
CREATE TABLE IF NOT EXISTS trade_flags (
  name TEXT PRIMARY KEY,
  value BOOLEAN NOT NULL,
  changed_by BIGINT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
