-- Phase 4: published analyses (ideas), profiles, follows, comments, moderation, script marketplace, learning content.

ALTER TABLE users ADD COLUMN IF NOT EXISTS handle TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';      -- user | mod | admin
ALTER TABLE users ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ;                  -- no posting at all
ALTER TABLE users ADD COLUMN IF NOT EXISTS muted_until TIMESTAMPTZ;                -- temporary posting stop
CREATE UNIQUE INDEX IF NOT EXISTS users_handle ON users(lower(handle)) WHERE handle IS NOT NULL;

ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS link TEXT;                       -- social notifications reuse the bell

CREATE TABLE IF NOT EXISTS ideas (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  tf TEXT NOT NULL,
  direction TEXT NOT NULL,                 -- long | short | neutral
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  entry NUMERIC NOT NULL,                  -- server price at publish time; never user-supplied
  target NUMERIC,                          -- fixed at publish (changing it would rewrite the track record)
  stop NUMERIC,
  horizon_at TIMESTAMPTZ NOT NULL,
  chart JSONB NOT NULL DEFAULT '{}'::jsonb,-- chart type, overlays, studies, drawings
  status TEXT NOT NULL DEFAULT 'open',     -- open | target | stop | expired
  resolved_at TIMESTAMPTZ,
  resolved_price NUMERIC,
  checked_at TIMESTAMPTZ,
  likes INT NOT NULL DEFAULT 0,
  comments INT NOT NULL DEFAULT 0,
  views INT NOT NULL DEFAULT 0,
  hidden BOOLEAN NOT NULL DEFAULT false,   -- moderation
  deleted_at TIMESTAMPTZ,                  -- author delete: hidden but kept for the track record
  edits INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ideas_feed ON ideas(created_at DESC) WHERE NOT hidden AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ideas_symbol ON ideas(symbol, created_at DESC);
CREATE INDEX IF NOT EXISTS ideas_user ON ideas(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ideas_open ON ideas(checked_at NULLS FIRST) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS idea_revisions (  -- every text edit, so history can be shown
  idea_id BIGINT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  n INT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (idea_id, n)
);
CREATE TABLE IF NOT EXISTS idea_updates (    -- dated follow-up notes by the author
  id BIGSERIAL PRIMARY KEY,
  idea_id BIGINT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  price NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS comments (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- idea | symbol | article | listing
  ref TEXT NOT NULL,
  parent_id BIGINT REFERENCES comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  likes INT NOT NULL DEFAULT 0,
  hidden BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS comments_ref ON comments(kind, ref, created_at);
CREATE INDEX IF NOT EXISTS comments_user ON comments(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS likes (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- idea | comment | listing
  ref_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, ref_id)
);
CREATE TABLE IF NOT EXISTS saves (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idea_id BIGINT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idea_id)
);
CREATE TABLE IF NOT EXISTS follows (
  follower_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- user | symbol
  target TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, kind, target)
);
CREATE INDEX IF NOT EXISTS follows_target ON follows(kind, target);
CREATE TABLE IF NOT EXISTS blocks (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id BIGSERIAL PRIMARY KEY,
  reporter_id BIGINT REFERENCES users(id) ON DELETE SET NULL,  -- NULL: automatic filter
  kind TEXT NOT NULL,                      -- idea | comment | user | listing | article
  ref TEXT NOT NULL,
  reason TEXT NOT NULL,                    -- advice | spam | channel | abuse | impersonation | manipulation | other
  note TEXT NOT NULL DEFAULT '',
  priority INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open',     -- open | actioned | dismissed
  handled_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  handled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_open ON reports(priority DESC, created_at) WHERE status = 'open';
CREATE UNIQUE INDEX IF NOT EXISTS reports_once ON reports(reporter_id, kind, ref) WHERE reporter_id IS NOT NULL;

-- Append-only moderation log: rows can be added, never changed or removed.
CREATE TABLE IF NOT EXISTS mod_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id BIGINT,                         -- NULL: automatic
  action TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION mod_log_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'mod_log is append-only'; END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS mod_log_no_change ON mod_log;
CREATE TRIGGER mod_log_no_change BEFORE UPDATE OR DELETE ON mod_log FOR EACH ROW EXECUTE FUNCTION mod_log_immutable();

-- Script marketplace
CREATE TABLE IF NOT EXISTS listings (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  mode TEXT NOT NULL,                      -- open (code visible) | protected (run-only)
  price_toman BIGINT NOT NULL DEFAULT 0,   -- 0 = free; paid needs MARKET_PAID_ENABLED
  code BYTEA NOT NULL,                     -- sealed snapshot, aad ls:<id>
  is_strategy BOOLEAN NOT NULL DEFAULT false,
  version INT NOT NULL DEFAULT 1,
  installs INT NOT NULL DEFAULT 0,
  likes INT NOT NULL DEFAULT 0,
  hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS listing_access (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'free',       -- free | purchased
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
-- paper bots may run a protected listing instead of an own script
ALTER TABLE paper_bots ADD COLUMN IF NOT EXISTS listing_id BIGINT REFERENCES listings(id) ON DELETE CASCADE;

-- Learning content
CREATE TABLE IF NOT EXISTS articles (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  author_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  level TEXT NOT NULL DEFAULT 'beginner',  -- beginner | intermediate | advanced
  status TEXT NOT NULL DEFAULT 'draft',    -- draft | published | hidden
  views INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ
);
ALTER TABLE paper_bots ALTER COLUMN script_id DROP NOT NULL;
ALTER TABLE ideas ADD COLUMN IF NOT EXISTS symbol_name TEXT NOT NULL DEFAULT '';
