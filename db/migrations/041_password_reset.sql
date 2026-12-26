-- Password recovery by email: single-use links, only the hash of each token is stored.
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_resets_user ON password_resets(user_id);
-- The seeded answer described a way that did not work; an answer edited in the panel is left alone.
UPDATE faqs SET a='در صفحه‌ی ورود «رمز را فراموش کرده‌اید؟» را بزنید. پیوند ساخت رمز تازه به ایمیلتان می‌آید و ۳۰ دقیقه اعتبار دارد. اگر شماره‌ی موبایلتان در حساب تأیید شده باشد، با کد پیامکی هم می‌توانید رمز تازه بگذارید.'
  WHERE a='با شماره‌ی موبایل و کد یک‌بارمصرف پیامکی وارد شوید و از حساب کاربری رمز تازه بگذارید.';
