-- CreateTable
CREATE TABLE "topics" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topic_problems" (
    "topic_id" TEXT NOT NULL,
    "problem_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "topic_problems_pkey" PRIMARY KEY ("topic_id","problem_id")
);

-- CreateTable
CREATE TABLE "topic_problem_progress" (
    "user_id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "problem_id" TEXT NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topic_problem_progress_pkey" PRIMARY KEY ("user_id","topic_id","problem_id")
);

-- CreateIndex
CREATE INDEX "topics_category_idx" ON "topics"("category");

-- CreateIndex
CREATE INDEX "topics_difficulty_idx" ON "topics"("difficulty");

-- CreateIndex
CREATE INDEX "topics_is_active_idx" ON "topics"("is_active");

-- CreateIndex
CREATE INDEX "topic_problems_problem_id_idx" ON "topic_problems"("problem_id");

-- CreateIndex
CREATE INDEX "topic_problem_progress_topic_id_problem_id_idx" ON "topic_problem_progress"("topic_id", "problem_id");

-- AddForeignKey
ALTER TABLE "topic_problems" ADD CONSTRAINT "topic_problems_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_problems" ADD CONSTRAINT "topic_problems_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_problem_progress" ADD CONSTRAINT "topic_problem_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_problem_progress" ADD CONSTRAINT "topic_problem_progress_topic_id_problem_id_fkey" FOREIGN KEY ("topic_id", "problem_id") REFERENCES "topic_problems"("topic_id", "problem_id") ON DELETE CASCADE ON UPDATE CASCADE;
