-- Phase 2: intraday order-book snapshots (collected by scripts/tse-collect during the session)
-- and saved option strategies (payload encrypted like portfolios).
CREATE TABLE IF NOT EXISTS tse_book (
  ins_code TEXT NOT NULL,
  t TIMESTAMPTZ NOT NULL,
  last NUMERIC NOT NULL,          -- toman
  volume BIGINT NOT NULL,         -- cumulative shares traded today
  levels JSONB NOT NULL,          -- [[bidQty,bidCount,bid,ask,askCount,askQty], ...] up to 5
  PRIMARY KEY (ins_code, t)
);
CREATE INDEX IF NOT EXISTS tse_book_t ON tse_book(t);

CREATE TABLE IF NOT EXISTS option_strategies (
  id UUID PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload BYTEA NOT NULL,         -- AES-256-GCM, aad s:<id>
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS option_strategies_user ON option_strategies(user_id);
