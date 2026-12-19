-- Time-sliced orders (TWAP): one parent split into equal market orders over time; each slice passes the
-- same risk checks as any automated order and is cancelled by the kill switch.
CREATE TABLE IF NOT EXISTS trade_schedules (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  connection_id BIGINT NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('buy','sell')),
  total_qty NUMERIC NOT NULL,
  slices INT NOT NULL CHECK (slices BETWEEN 2 AND 100),
  every_sec INT NOT NULL CHECK (every_sec BETWEEN 30 AND 86400),
  done_slices INT NOT NULL DEFAULT 0,
  sent_qty NUMERIC NOT NULL DEFAULT 0,
  next_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'active',   -- active | done | canceled | error
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trade_schedules_due ON trade_schedules(next_at) WHERE status='active';
CREATE INDEX IF NOT EXISTS trade_schedules_user ON trade_schedules(user_id, created_at DESC);
