-- Charting extras: several named watchlists with notes/colours, indicator templates, shared chart snapshots,
-- multi-chart layouts and replay practice results.
CREATE TABLE IF NOT EXISTS watchlists (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  position INT NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]',   -- [{symbol, note?, color?}]
  columns JSONB NOT NULL DEFAULT '["last","chg"]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS watchlists_user ON watchlists(user_id, position);
CREATE TABLE IF NOT EXISTS chart_templates (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data JSONB NOT NULL,                 -- {overlays, studies}
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
CREATE TABLE IF NOT EXISTS chart_shares (
  id TEXT PRIMARY KEY,                 -- unguessable (128-bit) id
  user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
  data JSONB NOT NULL,                 -- {symbol, tf, type, overlays, studies, drawings}
  views INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS chart_multi (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data JSONB NOT NULL,                 -- {grid, sync, cells:[{symbol, tf, type}]}
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, name)
);
CREATE TABLE IF NOT EXISTS replay_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  tf TEXT NOT NULL,
  start_t BIGINT NOT NULL,
  trades JSONB NOT NULL,               -- [{side, t, price, exitT, exitPrice}]
  pnl_pct NUMERIC NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
