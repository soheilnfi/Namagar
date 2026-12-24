-- Admin broadcasts: one row per in-app announcement sent to a segment of users (the notifications themselves are rows of alert_events).
CREATE TABLE IF NOT EXISTS broadcasts (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  segment JSONB NOT NULL,               -- { kind: all | free | paid | plan | new | staff, plan?, days? }
  message TEXT NOT NULL,
  link TEXT,                            -- a path inside the site, or NULL
  recipients INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS broadcasts_time ON broadcasts(created_at DESC);

-- The subscription list looks up, per user, the last admin change and the last referral reward; the user page reads admin_log by target too.
CREATE INDEX IF NOT EXISTS admin_log_target ON admin_log(target, id DESC);
CREATE INDEX IF NOT EXISTS referral_rewards_referrer ON referral_rewards(referrer_id, created_at DESC);
