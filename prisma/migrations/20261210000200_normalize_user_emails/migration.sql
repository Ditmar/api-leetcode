
BEGIN;

-- Prevent concurrent writes during email normalization.
LOCK TABLE "users" IN SHARE ROW EXCLUSIVE MODE;

-- Abort safely if normalization would create duplicate emails.
DO $$
BEGIN
    IF EXISTS (
        SELECT LOWER(BTRIM("email"))
        FROM "users"
        GROUP BY LOWER(BTRIM("email"))
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Cannot normalize user emails: duplicate emails exist';
    END IF;
END $$;

-- Normalize existing email addresses.
UPDATE "users"
SET "email" = LOWER(BTRIM("email"))
WHERE "email" <> LOWER(BTRIM("email"));

-- Enforce normalized email addresses at database level.
ALTER TABLE "users"
ADD CONSTRAINT "users_email_normalized_check"
CHECK ("email" = LOWER(BTRIM("email")));

COMMIT;
