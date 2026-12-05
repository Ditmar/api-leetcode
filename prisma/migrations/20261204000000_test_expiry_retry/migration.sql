ALTER TABLE "test_sessions" ADD COLUMN "grading_retry_at" TIMESTAMP(3);
CREATE INDEX "test_sessions_is_active_expires_at_grading_retry_at_idx" ON "test_sessions"("is_active", "expires_at", "grading_retry_at");
