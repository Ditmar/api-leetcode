ALTER TABLE "users"
ADD COLUMN "username" TEXT,
ADD COLUMN "bio" VARCHAR(256),
ADD COLUMN "avatar_url" TEXT,
ADD COLUMN "avatar_data" BYTEA,
ADD COLUMN "avatar_content_type" TEXT,
ADD COLUMN "preferences" JSONB NOT NULL DEFAULT '{"defaultLanguage":"javascript","theme":"system","editorFontSize":14,"editorTabSize":2}'::jsonb;

UPDATE "users"
SET "username" = 'user_' || replace("id"::text, '-', '');

ALTER TABLE "users"
ALTER COLUMN "username" SET NOT NULL;

CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
