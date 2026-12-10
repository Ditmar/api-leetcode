-- Prisma has represented existing outbox dates as UTC. Preserve those instants
-- explicitly instead of interpreting them in the migration session time zone.
ALTER TABLE "submission_outbox"
  ALTER COLUMN "requested_at" TYPE TIMESTAMPTZ(3) USING "requested_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "published_at" TYPE TIMESTAMPTZ(3) USING "published_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "lease_until" TYPE TIMESTAMPTZ(3) USING "lease_until" AT TIME ZONE 'UTC',
  ALTER COLUMN "next_attempt_at" TYPE TIMESTAMPTZ(3) USING "next_attempt_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "completed_at" TYPE TIMESTAMPTZ(3) USING "completed_at" AT TIME ZONE 'UTC';
