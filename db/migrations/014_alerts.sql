-- Alerts, part 2 (spec §8): technical/event/portfolio conditions, grouping and pause, quiet hours,
-- verified delivery channels (email, Telegram, Bale, Eitaa, SMS, voice call) with a per-channel log.
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS params JSONB NOT NULL DEFAULT '{}';
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS state JSONB NOT NULL DEFAULT '{}';     -- worker memory (last bar, last letter, …)
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS group_name TEXT;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS paused BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS portfolio_id BIGINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS alert_prefs JSONB NOT NULL DEFAULT '{}';  -- quiet hours, detail in insecure channels
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS channel_links (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,                 -- telegram | bale | eitaa
  target TEXT NOT NULL,                  -- sealed chat id (and for eitaa the user's own eitaayar token)
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, channel)
);
CREATE TABLE IF NOT EXISTS channel_codes (
  code TEXT PRIMARY KEY,                 -- one-time, short-lived
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  pending TEXT,                          -- sealed target waiting for confirmation (eitaa, email)
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS alert_deliveries (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alert_id BIGINT,
  channel TEXT NOT NULL,
  ok BOOLEAN NOT NULL,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alert_deliveries_cap ON alert_deliveries(user_id, channel, created_at);
CREATE TABLE IF NOT EXISTS bot_offsets (channel TEXT PRIMARY KEY, offset_id BIGINT NOT NULL DEFAULT 0);
