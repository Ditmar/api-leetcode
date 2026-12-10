ALTER TABLE "submission_outbox"
 ADD COLUMN "claim_token" TEXT,
 ADD COLUMN "lease_until" TIMESTAMP(3),
 ADD COLUMN "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 ADD COLUMN "completed_at" TIMESTAMP(3);
CREATE INDEX "submission_outbox_completed_at_next_attempt_at_lease_until_idx"
 ON "submission_outbox"("completed_at", "next_attempt_at", "lease_until");
