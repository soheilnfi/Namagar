-- Phase 3: scripts (encrypted, versioned), backtest job queue, paper trading, contests, API keys, AI usage.
CREATE TABLE IF NOT EXISTS scripts (
  id UUID PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload BYTEA NOT NULL,            -- AES-256-GCM {name, code}, aad sc:<id>
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scripts_user ON scripts(user_id);
CREATE TABLE IF NOT EXISTS script_versions (
  script_id UUID NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
  version INT NOT NULL,
  payload BYTEA NOT NULL,            -- aad sv:<id>:<version>
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (script_id, version)
);

-- Backtests run in their own worker process (scripts/backtest-worker), never in the web server.
CREATE TABLE IF NOT EXISTS backtest_jobs (
  id UUID PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','error')),
  payload BYTEA NOT NULL,            -- request incl. script source, aad bt:<id>
  result BYTEA,                      -- aad btr:<id>
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS backtest_jobs_queue ON backtest_jobs(status, created_at);
CREATE INDEX IF NOT EXISTS backtest_jobs_user ON backtest_jobs(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS contests (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('IRT','USDT')),
  initial NUMERIC NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS paper_accounts (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('IRT','USDT')),
  initial NUMERIC NOT NULL,
  cash NUMERIC NOT NULL,             -- free cash (limit-buy reservations already taken out)
  contest_id BIGINT REFERENCES contests(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, contest_id)
);
CREATE INDEX IF NOT EXISTS paper_accounts_user ON paper_accounts(user_id);
CREATE TABLE IF NOT EXISTS paper_positions (
  account_id BIGINT NOT NULL REFERENCES paper_accounts(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  qty NUMERIC NOT NULL,
  avg_price NUMERIC NOT NULL,
  PRIMARY KEY (account_id, symbol)
);
CREATE TABLE IF NOT EXISTS paper_orders (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES paper_accounts(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('buy','sell')),
  type TEXT NOT NULL CHECK (type IN ('market','limit')),
  qty NUMERIC NOT NULL,
  limit_price NUMERIC,
  reserved NUMERIC NOT NULL DEFAULT 0,  -- cash held for an open limit buy
  status TEXT NOT NULL CHECK (status IN ('open','filled','canceled','rejected')),
  fill_price NUMERIC, fee NUMERIC,
  source TEXT NOT NULL DEFAULT 'manual', -- manual | bot:<id>
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  filled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS paper_orders_acc ON paper_orders(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS paper_orders_open ON paper_orders(status) WHERE status = 'open';
CREATE TABLE IF NOT EXISTS paper_bots (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES paper_accounts(id) ON DELETE CASCADE,
  script_id UUID NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  tf TEXT NOT NULL,
  inputs JSONB NOT NULL DEFAULT '{}',
  size NUMERIC NOT NULL,             -- fraction of free cash per entry
  active BOOLEAN NOT NULL DEFAULT true,
  last_bar BIGINT,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,              -- first characters, for display only
  hash TEXT NOT NULL UNIQUE,         -- sha256 of the full key; the key itself is never stored
  scopes TEXT[] NOT NULL,
  ips TEXT[] NOT NULL DEFAULT '{}',  -- empty = any address
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS api_keys_user ON api_keys(user_id);
CREATE TABLE IF NOT EXISTS api_usage (
  key_id BIGINT NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, day)
);
CREATE TABLE IF NOT EXISTS webhooks (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret BYTEA NOT NULL,             -- sealed, aad wh:<user_id>
  last_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  requests INT NOT NULL DEFAULT 0,
  tokens INT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
-- A small anonymous sample of answers for quality review (no user id), kept 30 days.
CREATE TABLE IF NOT EXISTS ai_samples (
  id BIGSERIAL PRIMARY KEY,
  mode TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  tools TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
