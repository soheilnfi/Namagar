-- Permanent end-of-day archive of the Tehran exchange board: one row per stock and trading day, written by
-- scripts/tse-collect during the session (the last write of the day stays). It is what lets filters, breadth
-- and sector rotation look at past days; tse_book keeps the 30-second snapshots for one week only.
CREATE TABLE IF NOT EXISTS tse_daily (
  ins_code TEXT NOT NULL,
  d DATE NOT NULL,                 -- trading day, Tehran time
  symbol TEXT NOT NULL,
  sector TEXT NOT NULL DEFAULT '',
  first NUMERIC, high NUMERIC, low NUMERIC, last NUMERIC,   -- toman
  close NUMERIC NOT NULL,
  yesterday NUMERIC,               -- the exchange's reference price: already adjusted on ex-dividend and capital-increase days
  max_allowed NUMERIC, min_allowed NUMERIC,
  volume BIGINT, value NUMERIC, trades INT, shares BIGINT,
  eps NUMERIC, pe NUMERIC,
  buy_i_vol BIGINT, buy_n_vol BIGINT, sell_i_vol BIGINT, sell_n_vol BIGINT,
  buy_i_count INT, buy_n_count INT, sell_i_count INT, sell_n_count INT,
  queue SMALLINT,                  -- 1 buy queue, -1 sell queue, 0 none; NULL on backfilled days (the book of past days is not published)
  levels JSONB,                    -- first three book levels at the last snapshot: [[bidQty,bidCount,bid,ask,askCount,askQty], ...]
  src TEXT NOT NULL DEFAULT 'live' CHECK (src IN ('live','backfill')),
  PRIMARY KEY (ins_code, d)
);
CREATE INDEX IF NOT EXISTS tse_daily_d ON tse_daily(d);
