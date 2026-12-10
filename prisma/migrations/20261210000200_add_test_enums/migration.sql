
-- Drop the constraint before changing the column type
ALTER TABLE "questions"
DROP CONSTRAINT "questions_selection_mode_check";

-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('MCQ', 'PROGRAMMING');

-- AlterTable: tests
ALTER TABLE "tests"
ALTER COLUMN "difficulty"
TYPE "Difficulty"
USING (UPPER(TRIM("difficulty"))::"Difficulty");

-- AlterTable: questions
ALTER TABLE "questions"
ALTER COLUMN "difficulty"
TYPE "Difficulty"
USING (UPPER(TRIM("difficulty"))::"Difficulty"),
ALTER COLUMN "type"
TYPE "QuestionType"
USING (UPPER(TRIM("type"))::"QuestionType");

-- Restore the constraint
ALTER TABLE "questions"
ADD CONSTRAINT "questions_selection_mode_check"
CHECK (("type" = 'MCQ') = ("selection_mode" IS NOT NULL));
