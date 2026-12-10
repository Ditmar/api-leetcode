BEGIN;

CREATE TYPE "SelectionMode" AS ENUM ('SINGLE', 'MULTIPLE');
ALTER TABLE "questions" ADD COLUMN "selection_mode" "SelectionMode";
ALTER TABLE "answers" ADD COLUMN "selected_options" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Audit the question definitions before deriving a mode or replacing the old column.
DO $$
DECLARE
    invalid_question TEXT;
    lowercase_ascii CONSTANT TEXT := 'abcdefghijklmnopqrstuvwxyz';
    uppercase_ascii CONSTANT TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    whitespace TEXT := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
BEGIN
    WITH question_options AS (
        SELECT q.id, option.value -> 'id' AS id_json,
               translate(btrim(option.value ->> 'id', whitespace), lowercase_ascii, uppercase_ascii)
                   COLLATE "C" AS normalized_id
        FROM "questions" q
        CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END
        ) AS option(value)
        WHERE q.type = 'MCQ'
    ), question_keys AS (
        SELECT q.id, entry.value,
               translate(btrim(entry.value #>> '{}', whitespace), lowercase_ascii, uppercase_ascii)
                   COLLATE "C" AS normalized_id
        FROM "questions" q
        CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(q.correct_answer) = 'array' THEN q.correct_answer ELSE '[]'::jsonb END
        ) AS entry(value)
        WHERE q.type = 'MCQ'
    ), invalid AS (
        SELECT q.id FROM "questions" q
        WHERE q.type = 'MCQ'
          AND NOT EXISTS (SELECT FROM question_keys k WHERE k.id = q.id)
        UNION ALL
        SELECT o.id FROM question_options o
        WHERE jsonb_typeof(o.id_json) IS DISTINCT FROM 'string' OR o.normalized_id = ''
        UNION ALL
        SELECT o.id FROM question_options o GROUP BY o.id, o.normalized_id HAVING count(*) > 1
        UNION ALL
        SELECT k.id FROM question_keys k
        WHERE jsonb_typeof(k.value) IS DISTINCT FROM 'string' OR k.normalized_id = ''
           OR NOT EXISTS (
               SELECT FROM question_options o WHERE o.id = k.id AND o.normalized_id = k.normalized_id
           )
        UNION ALL
        SELECT k.id FROM question_keys k GROUP BY k.id, k.normalized_id HAVING count(*) > 1
    )
    SELECT id INTO invalid_question FROM invalid ORDER BY id LIMIT 1;

    IF FOUND THEN
        RAISE EXCEPTION 'Invalid or colliding option identifiers in MCQ question %', invalid_question;
    END IF;
END $$;

UPDATE "questions"
SET "selection_mode" = CASE WHEN jsonb_array_length("correct_answer") = 1
    THEN 'SINGLE'::"SelectionMode" ELSE 'MULTIPLE'::"SelectionMode" END
WHERE "type" = 'MCQ';

ALTER TABLE "questions" ADD CONSTRAINT "questions_selection_mode_check"
CHECK (("type" = 'MCQ') = ("selection_mode" IS NOT NULL));

UPDATE "answers"
SET "selected_options" = ARRAY["selected_option"]
WHERE "selected_option" IS NOT NULL;

ALTER TABLE "answers" DROP COLUMN "selected_option";

COMMIT;
