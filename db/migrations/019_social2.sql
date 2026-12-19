-- Step 7: reshare, direct messages, symbol chat rooms, news, economic calendar.
ALTER TABLE ideas ADD COLUMN IF NOT EXISTS reshares INT NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS reshares (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idea_id BIGINT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idea_id)
);
CREATE INDEX IF NOT EXISTS reshares_user ON reshares(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dm_threads (
  id BIGSERIAL PRIMARY KEY,
  a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,   -- a < b
  b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_by BIGINT NOT NULL,
  last_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (a, b), CHECK (a < b)
);
CREATE TABLE IF NOT EXISTS dm_messages (
  id BIGSERIAL PRIMARY KEY,
  thread_id BIGINT NOT NULL REFERENCES dm_threads(id) ON DELETE CASCADE,
  sender_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS dm_messages_thread ON dm_messages(thread_id, id DESC);

CREATE TABLE IF NOT EXISTS room_messages (
  id BIGSERIAL PRIMARY KEY,
  room TEXT NOT NULL,                       -- instrument symbol, or "s:<sector>"
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS room_messages_room ON room_messages(room, id DESC);

CREATE TABLE IF NOT EXISTS news_items (
  id BIGSERIAL PRIMARY KEY,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  link TEXT NOT NULL UNIQUE,
  summary TEXT NOT NULL DEFAULT '',
  symbols TEXT[] NOT NULL DEFAULT '{}',
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  hidden BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS news_time ON news_items(published_at DESC);
CREATE INDEX IF NOT EXISTS news_symbols ON news_items USING GIN(symbols);

CREATE TABLE IF NOT EXISTS econ_events (
  id BIGSERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL,
  country TEXT NOT NULL DEFAULT 'IR',
  title TEXT NOT NULL,
  importance SMALLINT NOT NULL DEFAULT 2,  -- 1 low, 2 medium, 3 high
  actual TEXT NOT NULL DEFAULT '',
  forecast TEXT NOT NULL DEFAULT '',
  previous TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS econ_at ON econ_events(at);
