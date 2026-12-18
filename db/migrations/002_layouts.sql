-- Per-account chart state. symbol '*' holds global settings (timeframe, type, indicators).
CREATE TABLE IF NOT EXISTS chart_layouts (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, symbol)
);
