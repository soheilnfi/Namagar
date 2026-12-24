-- Content programme: articles get a publishing workflow (draft → scheduled → published), SEO fields and a topic map.
-- Only additive changes: existing rows keep their status and text.
ALTER TABLE articles
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ,                       -- when the scheduler publishes a 'scheduled' row
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),  -- last change of the text (shown to readers, dateModified)
  ADD COLUMN IF NOT EXISTS updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT '',              -- key in lib/learn/categories.ts
  ADD COLUMN IF NOT EXISTS meta_title TEXT NOT NULL DEFAULT '',            -- <title>; falls back to title
  ADD COLUMN IF NOT EXISTS meta_description TEXT NOT NULL DEFAULT '',      -- falls back to summary (the excerpt)
  ADD COLUMN IF NOT EXISTS keyword TEXT NOT NULL DEFAULT '',               -- primary keyword
  ADD COLUMN IF NOT EXISTS keywords TEXT[] NOT NULL DEFAULT '{}',          -- secondary keywords
  ADD COLUMN IF NOT EXISTS cover_alt TEXT NOT NULL DEFAULT '',             -- alt text of the generated cover
  ADD COLUMN IF NOT EXISTS author_name TEXT NOT NULL DEFAULT '',           -- shown byline; empty = editorial team
  ADD COLUMN IF NOT EXISTS pillar BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS product_link TEXT NOT NULL DEFAULT '',          -- the product page this article leads to
  ADD COLUMN IF NOT EXISTS source_hash TEXT;                               -- hash of the content file it was loaded from; NULL once edited in the panel
-- 'hidden' is the old value for a withdrawn article; 'scheduled' always has a time.
ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_status_ok;
ALTER TABLE articles ADD CONSTRAINT articles_status_ok CHECK (status IN ('draft','scheduled','published','hidden') AND (status <> 'scheduled' OR scheduled_at IS NOT NULL));
CREATE INDEX IF NOT EXISTS articles_due ON articles(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS articles_pub ON articles(published_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS articles_cat ON articles(category, published_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS articles_tags ON articles USING gin(tags);

-- The topic map: one row per planned article, in publishing order. An article belongs to its topic by slug.
CREATE TABLE IF NOT EXISTS content_topics (
  id INT PRIMARY KEY,                       -- position in the plan (1 = first to publish)
  cluster TEXT NOT NULL,                    -- category key; every cluster has one pillar
  pillar BOOLEAN NOT NULL DEFAULT false,
  keyword TEXT NOT NULL UNIQUE,             -- primary keyword: never shared by two topics
  keywords TEXT[] NOT NULL DEFAULT '{}',
  intent TEXT NOT NULL,                     -- informational | howto | comparison | tool
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  tags TEXT[] NOT NULL DEFAULT '{}',
  link TEXT NOT NULL,                       -- product page to link to
  demand INT NOT NULL DEFAULT 0,            -- evidence score, not a search volume
  evidence TEXT NOT NULL DEFAULT '',        -- where the demand signal came from
  planned_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
