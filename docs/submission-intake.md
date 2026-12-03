# API-031: queued submission intake

Part of #85. Requests are validated, persisted with an outbox job and read only
by their owner. No student code executes inside the HTTP request.

## Durable intake

The Prisma adapter atomically enforces 3 pending jobs and 10 requests per rolling
minute per user, then inserts the submission and job under a PostgreSQL
transaction-level advisory lock. READ COMMITTED ensures a request that waited on
another request sees its committed records. Database time defines the rolling
minute. Both run and submit count. Failed outbox insertion rolls back the whole
submission. Job messages contain IDs and metadata, never source or test cases.

The in-memory JobQueue is a test fake and is never registered for production.
API-043 relays committed outbox records to RabbitMQ; HTTP does not publish after
a bare insert that could lose jobs in a crash.

## Routes

- POST /api/submissions/run and POST /api/submissions return 202 with
  {data:{submissionId,status:'pending'}} after durable acceptance.
- GET /api/submissions/:id returns the owned record or the same 404 for missing,
  malformed and other users' IDs.
- GET /api/submissions lists only own submit history, excluding practice runs,
  with problemId, language, status, page and limit filters.
- The legacy /api/users/:id/submissions alias permits only the same user.
- Results use an explicit DTO. Hidden and unknown test cases expose only passed.
  Visibility is read from problem metadata, not a flag in worker JSON.
- Invalid requests return 400, missing/unpublished problems 404, limits 429 with
  Retry-After: 60, and unavailable storage/queue 503. Internal errors stay private.
- OpenAPI documents pending/running/final statuses, including system_error.

## Deployment gate and migration

CODE_EXECUTION_QUEUE_ENABLED is validated as true or false, default false.
Until API-043's durable relay and worker are ready, intake returns 503 and writes
nothing. Existing records remain readable. Do not enable the flag merely because
HTTP/database tests pass. This PR does not change deployed settings.

Migration 20261203000000_submission_outbox adds an outbox table and user/time
index without changing existing problem or execution-result formats. Use the
normal migration pipeline. API-043 must publish rows with publishedAt IS NULL,
retain jobId on retries and mark rows only after broker confirmation. A crash
between confirmation and marking may duplicate delivery: workers must be
idempotent. Outbox records survive API restarts.

The composition root now uses QueuedSubmissionsController and the Prisma store;
it no longer registers DefaultExecutionWorker, which returned fake acceptance
and fixed metrics. Old classes remain temporarily to reconcile Marco's #164
local Python/E2E support, but they are not the runtime route implementation.

## Verification

npm test runs HTTP and unit checks. Real transaction tests require a local
PostgreSQL database named api031_test, migrated with prisma migrate deploy, and
SUBMISSION_TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:55431/api031_test.
Run npm test -- --run test/submissions. These tests refuse nonlocal or differently
named databases and never fall back to application DATABASE_URL. They clean up
only their own fixture IDs. CI provisions PostgreSQL and runs migrations/tests.

Tests cover 12 concurrent requests accepting exactly 3 jobs, the rolling-minute
limit, rollback after outbox failure, reopening from another connection, owner
isolation, hidden-case redaction, history filters and the default-off gate.

## Pending before closing #85

- Reconcile overlapping #164 before merging; do not restore the local fake queue.
- API-043 must relay the outbox and execute with API-030/API-044, persist results
  and update solved/attempted statistics with API-029.
- Align SPA UUID/result DTOs and system_error handling.
- Verify the full SPA-to-worker flow and crash/retry behavior in ppd before
  enabling intake. Keep this PR in draft until those integrations are ready.
