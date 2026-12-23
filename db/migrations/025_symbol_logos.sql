-- Symbol logos uploaded in the admin panel; symbols without one keep their drawn badge.
CREATE TABLE IF NOT EXISTS symbol_logos (
  symbol TEXT PRIMARY KEY,
  mime TEXT NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp')),
  data BYTEA NOT NULL CHECK (octet_length(data) <= 65536),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
