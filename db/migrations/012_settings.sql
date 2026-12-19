-- Runtime settings edited from the admin panel (feature flags, referral rules, banners, limits…). Code holds defaults;
-- a row here overrides them. Every change is logged with who made it.
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS admin_log (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target TEXT,
  before JSONB,
  after JSONB,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_log_time ON admin_log(created_at DESC);
CREATE OR REPLACE FUNCTION admin_log_immutable() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'admin_log is append-only'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS admin_log_no_change ON admin_log;
CREATE TRIGGER admin_log_no_change BEFORE UPDATE OR DELETE ON admin_log FOR EACH ROW EXECUTE FUNCTION admin_log_immutable();
