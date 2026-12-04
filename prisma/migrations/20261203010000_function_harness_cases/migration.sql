-- Additive: legacy stdin/stdout text is retained verbatim.
ALTER TABLE "problems"
  ADD COLUMN "function_name" TEXT,
  ADD COLUMN "number_tolerance" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "unordered_output" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "problems_function_name_check" CHECK ("function_name" IS NULL OR "function_name" ~ '^[A-Za-z][A-Za-z0-9_]{0,63}$'),
  ADD CONSTRAINT "problems_number_tolerance_check" CHECK ("number_tolerance" >= 0 AND "number_tolerance" < 'Infinity'::DOUBLE PRECISION);
ALTER TABLE "test_cases"
  ADD COLUMN "function_input" JSONB,
  ADD COLUMN "function_expected" JSONB,
  ADD CONSTRAINT "test_cases_function_pair_check" CHECK (
    ("function_input" IS NULL AND "function_expected" IS NULL)
    OR ("function_input" IS NOT NULL AND jsonb_typeof("function_input") = 'array' AND "function_expected" IS NOT NULL)
  );
