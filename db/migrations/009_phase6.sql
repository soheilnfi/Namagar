-- Phase 6: algorithmic trading on real (or sandbox) connections, copy trading.
CREATE TABLE IF NOT EXISTS trade_algos (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  connection_id BIGINT NOT NULL REFERENCES trade_connections(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  source TEXT NOT NULL,                    -- script:<id> | listing:<id> (where the frozen code came from)
  code BYTEA NOT NULL,                     -- frozen copy of the code, envelope-encrypted by the trade service
  symbol TEXT NOT NULL,
  tf TEXT NOT NULL,
  inputs JSONB NOT NULL DEFAULT '{}',
  qty NUMERIC NOT NULL,                    -- fixed quantity per entry
  status TEXT NOT NULL DEFAULT 'active',   -- active | paused | stopped
  last_bar BIGINT,
  last_signal TEXT,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trade_algos_active ON trade_algos(status) WHERE status='active';

ALTER TABLE trade_settings ADD COLUMN IF NOT EXISTS copy_leader BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS trade_copies (
  id BIGSERIAL PRIMARY KEY,
  follower_id BIGINT NOT NULL,
  leader_id BIGINT NOT NULL,
  connection_id BIGINT NOT NULL REFERENCES trade_connections(id) ON DELETE CASCADE,
  ratio NUMERIC NOT NULL,                  -- follower qty = leader qty × ratio
  max_qty JSONB NOT NULL DEFAULT '{}',     -- per symbol cap, optional
  status TEXT NOT NULL DEFAULT 'active',   -- active | paused | stopped
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (follower_id, leader_id, connection_id)
);
CREATE INDEX IF NOT EXISTS trade_copies_leader ON trade_copies(leader_id) WHERE status='active';
