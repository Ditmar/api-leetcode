CREATE TABLE "submission_outbox" (
    "job_id" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),
    CONSTRAINT "submission_outbox_pkey" PRIMARY KEY ("job_id"),
    CONSTRAINT "submission_outbox_mode_check" CHECK ("mode" IN ('run', 'submit')),
    CONSTRAINT "submission_outbox_attempt_check" CHECK ("attempt" >= 0),
    CONSTRAINT "submission_outbox_submission_id_fkey" FOREIGN KEY ("submission_id")
        REFERENCES "problem_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "submission_outbox_submission_id_key" ON "submission_outbox"("submission_id");
CREATE INDEX "submission_outbox_published_at_requested_at_idx" ON "submission_outbox"("published_at", "requested_at");
CREATE INDEX "problem_submissions_user_id_created_at_idx" ON "problem_submissions"("user_id", "created_at");
