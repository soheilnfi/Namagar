-- Account completion: session list, 2FA backup codes, phone/SMS login, referral, discount codes, organisations, account deletion.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS ip TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS user_agent TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS id BIGSERIAL;
CREATE UNIQUE INDEX IF NOT EXISTS sessions_id ON sessions(id);

CREATE TABLE IF NOT EXISTS totp_backup_codes (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,              -- sha256; shown to the user once
  used_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, code_hash)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;            -- E.164-ish 98912…; verified only
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS users_phone ON users(phone) WHERE phone IS NOT NULL;
CREATE TABLE IF NOT EXISTS phone_otps (
  phone TEXT NOT NULL,
  purpose TEXT NOT NULL,                -- login | verify
  code_hash TEXT NOT NULL,
  user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
  attempts INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (phone, purpose)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS ref_code TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by BIGINT REFERENCES users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_ref_code ON users(ref_code) WHERE ref_code IS NOT NULL;
CREATE TABLE IF NOT EXISTS referral_rewards (
  id BIGSERIAL PRIMARY KEY,
  referrer_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referee_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  days INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS discount_codes (
  code TEXT PRIMARY KEY,                -- upper case
  percent INT NOT NULL CHECK (percent BETWEEN 1 AND 100),
  plans TEXT[],                         -- null = every paid plan
  min_months INT NOT NULL DEFAULT 1,
  max_uses INT,                         -- null = unlimited
  per_user INT NOT NULL DEFAULT 1,
  used INT NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT true,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS discount_code TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS list_rial BIGINT;   -- price before discount
ALTER TABLE payments ADD COLUMN IF NOT EXISTS org_id BIGINT;

CREATE TABLE IF NOT EXISTS orgs (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  owner_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seats INT NOT NULL DEFAULT 5,
  plan TEXT,                            -- org plan applies to every member
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS org_members (
  org_id BIGINT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,                  -- invite target; user_id set on accept
  role TEXT NOT NULL DEFAULT 'member',  -- owner | admin | member
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, email)
);
CREATE UNIQUE INDEX IF NOT EXISTS org_members_user ON org_members(user_id) WHERE user_id IS NOT NULL AND accepted_at IS NOT NULL;

ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS account_events (       -- security log the user can see
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ip TEXT,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS account_events_user ON account_events(user_id, created_at DESC);
