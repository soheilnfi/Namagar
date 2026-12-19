-- Screener sharing (spec §6): private link or public library, copies, ratings and comments.
ALTER TABLE saved_screeners ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';  -- private | link | public
ALTER TABLE saved_screeners ADD COLUMN IF NOT EXISTS share_token TEXT UNIQUE;
ALTER TABLE saved_screeners ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE saved_screeners ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE saved_screeners ADD COLUMN IF NOT EXISTS copies INT NOT NULL DEFAULT 0;
ALTER TABLE saved_screeners ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS saved_screeners_public ON saved_screeners(visibility) WHERE visibility = 'public';
CREATE TABLE IF NOT EXISTS screener_ratings (
  screener_id UUID NOT NULL REFERENCES saved_screeners(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  PRIMARY KEY (screener_id, user_id)
);
CREATE TABLE IF NOT EXISTS screener_comments (
  id BIGSERIAL PRIMARY KEY,
  screener_id UUID NOT NULL REFERENCES saved_screeners(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS screener_comments_s ON screener_comments(screener_id, created_at);
