-- Key lines of each stock's financial statements (Codal ن-۱۰), written by scripts/tse-fundamentals.
-- Only the lines that do not depend on the share price are kept (toman); P/B, P/S and the like are computed from them
-- with the price of the day asked for. One row per statement, so a past day can be tested with the statement that
-- had been published by then.
CREATE TABLE IF NOT EXISTS tse_fundamentals (
  ins_code TEXT NOT NULL,
  period TEXT NOT NULL,              -- Jalali end of period as published, e.g. 1405/06/31
  months INT NOT NULL,               -- length of the period (3, 6, 9, 12)
  period_end DATE NOT NULL,          -- the same day in the Gregorian calendar
  published DATE,                    -- when the letter appeared on Codal (NULL: unknown, never used for past days)
  symbol TEXT NOT NULL,
  audited BOOLEAN NOT NULL DEFAULT false,
  consolidated BOOLEAN NOT NULL DEFAULT false,
  revenue NUMERIC, gross_profit NUMERIC, operating_profit NUMERIC, net_profit NUMERIC,
  eps NUMERIC,                       -- toman per share, for the period
  assets NUMERIC, equity NUMERIC, liabilities NUMERIC, cfo NUMERIC,
  url TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (ins_code, period, months)
);
CREATE INDEX IF NOT EXISTS tse_fundamentals_end ON tse_fundamentals (ins_code, period_end DESC);
-- When each stock was last looked up, also when nothing readable was found (banks and insurers publish other forms),
-- so the collector spreads its requests instead of asking for the same stocks again.
CREATE TABLE IF NOT EXISTS tse_fund_checks (
  ins_code TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  found BOOLEAN NOT NULL,
  note TEXT
);
