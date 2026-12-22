-- Named chart layouts (symbol + settings) and drawing style templates, per user.
CREATE TABLE IF NOT EXISTS chart_saved (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('layout','drawstyle')),
  name TEXT NOT NULL,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, name)
);
