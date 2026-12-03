-- Deploy with API writers stopped: old code must not insert plaintext after migration.
-- Preserve existing sessions by hashing their existing opaque bearer tokens once.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
LOCK TABLE "refresh_tokens" IN ACCESS EXCLUSIVE MODE;
UPDATE "refresh_tokens"
SET "token" = encode(digest(convert_to("token", 'UTF8'), 'sha256'), 'hex');
ALTER TABLE "refresh_tokens" ALTER COLUMN "token" TYPE VARCHAR(64);
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_token_sha256_check"
  CHECK ("token" ~ '^[0-9a-f]{64}$');
COMMIT;
