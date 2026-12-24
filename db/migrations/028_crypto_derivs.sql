-- Crypto derivatives archive, written by scripts/crypto-collect.
-- Liquidations are only published as a live stream, and the exchange keeps open-interest statistics for 30 days:
-- neither can be fetched later, so both are kept here.
CREATE TABLE IF NOT EXISTS crypto_liq (
  symbol TEXT NOT NULL,            -- futures ticker, e.g. BTCUSDT
  t TIMESTAMPTZ NOT NULL,          -- start of the 5-minute bucket
  long_usd NUMERIC NOT NULL DEFAULT 0,   -- longs closed by force (sell orders)
  short_usd NUMERIC NOT NULL DEFAULT 0,  -- shorts closed by force (buy orders)
  long_n INT NOT NULL DEFAULT 0,
  short_n INT NOT NULL DEFAULT 0,
  max_usd NUMERIC NOT NULL DEFAULT 0,    -- the largest single order in the bucket
  PRIMARY KEY (symbol, t)
);
CREATE INDEX IF NOT EXISTS crypto_liq_t ON crypto_liq(t);

CREATE TABLE IF NOT EXISTS crypto_deriv (
  symbol TEXT NOT NULL,
  t TIMESTAMPTZ NOT NULL,          -- snapshot time, every 5 minutes
  mark NUMERIC,
  oi NUMERIC,                      -- open interest in coins
  oi_usd NUMERIC,
  funding NUMERIC,                 -- last funding rate, fraction per interval
  ls_ratio NUMERIC,                -- long/short ratio, all accounts
  top_ratio NUMERIC,               -- long/short ratio of the largest accounts' positions
  PRIMARY KEY (symbol, t)
);
