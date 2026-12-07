-- API-029: problems module.
-- Keeps every existing row: tags move from problems.tags (TEXT[]) to tags/problem_tags,
-- test case input/output become JSON, and non-example test cases become hidden.

-- Problem: display number, judge settings, draft flag
ALTER TABLE "problems" ADD COLUMN "number" SERIAL NOT NULL;
ALTER TABLE "problems" ADD COLUMN IF NOT EXISTS "function_name" TEXT;
ALTER TABLE "problems" ADD COLUMN "output_tolerance" DOUBLE PRECISION;
ALTER TABLE "problems" ADD COLUMN "ignore_order" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "problems" ADD COLUMN "is_published" BOOLEAN NOT NULL DEFAULT true;

-- Number the existing problems by creation date (1, 2, 3...)
WITH ordered AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at", "id") AS n FROM "problems"
)
UPDATE "problems" p SET "number" = ordered.n FROM ordered WHERE ordered."id" = p."id";
SELECT setval(
  pg_get_serial_sequence('"problems"', 'number'),
  COALESCE((SELECT MAX("number") FROM "problems"), 0) + 1,
  false
);

CREATE UNIQUE INDEX "problems_number_key" ON "problems"("number");

-- Tags
CREATE TABLE "tags" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "problem_tags" (
    "problem_id" TEXT NOT NULL,
    "tag_id" TEXT NOT NULL,

    CONSTRAINT "problem_tags_pkey" PRIMARY KEY ("problem_id","tag_id")
);

CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");
CREATE INDEX "problem_tags_tag_id_idx" ON "problem_tags"("tag_id");

ALTER TABLE "problem_tags" ADD CONSTRAINT "problem_tags_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "problem_tags" ADD CONSTRAINT "problem_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Move the old TEXT[] tags into the new tables
INSERT INTO "tags" ("id", "name")
SELECT gen_random_uuid()::text, t.name
FROM (
  SELECT DISTINCT btrim(tag) AS name
  FROM "problems", unnest("tags") AS tag
  WHERE btrim(tag) <> ''
) t;

INSERT INTO "problem_tags" ("problem_id", "tag_id")
SELECT DISTINCT p."id", t."id"
FROM "problems" p, unnest(p."tags") AS tag
JOIN "tags" t ON t."name" = btrim(tag);

ALTER TABLE "problems" DROP COLUMN "tags";

-- Test cases: JSON input/output and a hidden flag
ALTER TABLE "test_cases" ADD COLUMN "is_hidden" BOOLEAN NOT NULL DEFAULT true;
UPDATE "test_cases" SET "is_hidden" = NOT "is_example";

ALTER TABLE "test_cases"
  ALTER COLUMN "input" SET DATA TYPE JSONB USING to_jsonb("input"),
  ALTER COLUMN "expected_output" SET DATA TYPE JSONB USING to_jsonb("expected_output");
