-- Portfolio, part 2 (spec §11): settings (cost method, target weights) sealed like the rest, and an optional
-- public percentage-only view behind an unguessable token (off by default, revocable).
ALTER TABLE portfolios ADD COLUMN IF NOT EXISTS meta_enc BYTEA;
ALTER TABLE portfolios ADD COLUMN IF NOT EXISTS share_token TEXT UNIQUE;
ALTER TABLE portfolios ADD COLUMN IF NOT EXISTS share_profile BOOLEAN NOT NULL DEFAULT false;  -- also listed on the owner's public profile
