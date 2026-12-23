-- Every instrument seen on the Tehran exchange (stocks, rights issues, funds, bonds). Filled from the market watch, so
-- names, search and symbol pages keep working while the exchange's site is unreachable. Options live too short to keep.
CREATE TABLE IF NOT EXISTS tse_symbols (
  ins_code TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('stock','right','fund','bond','other')),
  market TEXT NOT NULL,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
