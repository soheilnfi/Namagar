-- Website contact forms (business, brokers, education, advertising, careers, partners).
CREATE TABLE IF NOT EXISTS leads (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL,          -- email or phone, as typed
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',   -- new | contacted | closed
  note TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS leads_new ON leads(status, created_at DESC);
