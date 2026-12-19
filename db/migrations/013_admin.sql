-- Admin panel: everything an operator changes at runtime lives here (plans, symbols, pages, FAQ, tickets),
-- plus job heartbeats and data-provider health for the status page.
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  fa TEXT NOT NULL,
  monthly_toman BIGINT NOT NULL DEFAULT 0,
  limits JSONB NOT NULL,
  perks JSONB NOT NULL DEFAULT '[]',
  active BOOLEAN NOT NULL DEFAULT true,     -- can be bought
  public BOOLEAN NOT NULL DEFAULT true,     -- shown on the pricing page
  position INT NOT NULL DEFAULT 0,          -- rank: higher position = higher tier
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS instruments_admin (
  symbol TEXT PRIMARY KEY,
  data JSONB NOT NULL,                      -- {nameFa, market, quote, decimals, sources, timeframes?, tradingHours}
  enabled BOOLEAN NOT NULL DEFAULT true,
  position INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  published BOOLEAN NOT NULL DEFAULT false,
  in_footer BOOLEAN NOT NULL DEFAULT false,
  position INT NOT NULL DEFAULT 0,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS faqs (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'عمومی',
  q TEXT NOT NULL,
  a TEXT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS tickets (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general', -- general | billing | data | bug | account | trade
  status TEXT NOT NULL DEFAULT 'open',      -- open (waiting for staff) | answered (waiting for user) | closed
  priority INT NOT NULL DEFAULT 2,          -- 1 high … 3 low
  assigned_to BIGINT REFERENCES users(id) ON DELETE SET NULL,
  rating INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tickets_user ON tickets(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS tickets_queue ON tickets(status, priority, updated_at);
CREATE TABLE IF NOT EXISTS ticket_messages (
  id BIGSERIAL PRIMARY KEY,
  ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  staff BOOLEAN NOT NULL DEFAULT false,
  internal BOOLEAN NOT NULL DEFAULT false,  -- staff-only note
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ticket_messages_t ON ticket_messages(ticket_id, id);
CREATE TABLE IF NOT EXISTS job_heartbeats (
  name TEXT PRIMARY KEY,
  last_run TIMESTAMPTZ NOT NULL,
  ok BOOLEAN NOT NULL,
  detail TEXT,
  expect_sec INT NOT NULL DEFAULT 300        -- considered down when silent for 3× this
);
CREATE TABLE IF NOT EXISTS provider_health (
  provider TEXT PRIMARY KEY,
  last_ok TIMESTAMPTZ,
  last_error_at TIMESTAMPTZ,
  last_error TEXT,
  ok_count BIGINT NOT NULL DEFAULT 0,
  err_count BIGINT NOT NULL DEFAULT 0,
  avg_ms INT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS status_incidents (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'minor',   -- minor | major | maintenance
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
