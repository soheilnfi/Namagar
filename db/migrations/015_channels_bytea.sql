-- Sealed channel targets are binary (AES-GCM), not text.
ALTER TABLE channel_links ALTER COLUMN target TYPE BYTEA USING convert_to(target, 'UTF8');
ALTER TABLE channel_codes ALTER COLUMN pending TYPE BYTEA USING convert_to(pending, 'UTF8');
