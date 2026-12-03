# API-031: queued submission intake

Part of #85. This foundation defines the queue contract, validates requests and
creates pending records without running student code in the HTTP handler.

`QueueSubmission` accepts the authenticated user separately from the body;
caller-supplied `userId`, status, hidden cases and other extra fields are rejected.
IDs are UUID strings (ADR-003); JavaScript, Python, Java and C++ are supported by
the shared frontend contract, subject to actual runner availability.

The persistence port must atomically enforce 3 pending jobs and 10 requests per
minute per user, then insert both the pending submission and an outbox job under
a per-user lock. Both `run` and `submit` count. Publishing to RabbitMQ is a
separate, retryable relay step in API-043. HTTP returns 202 only after durable
acceptance. Infrastructure failures return 503; limits 429; unpublished or
missing problems 404. No expected output or student code is in the job message.

`InMemoryJobQueue` is a test fake, with idempotent publication and defensive
copies. It must never be used as production durability. The existing
`ProblemSubmission` table avoids colliding with company-test `Submission`; do not
create another table before coordinating with API-029 and PR #164.

## Pending integration

This PR does not replace the existing submission controller or claim production
execution. PR #164 by Marco adds a local Python support slice for SPA E2E; its
in-process queue is not the durable API-043 worker. Reconcile those changes before
wiring the new controller. API-029/030/044 are still dependencies.

- Implement the transactional Prisma intake/outbox with concurrency tests on
  PostgreSQL and connect API-043's durable relay. Never install the test fake.
- Mount POST /api/submissions/run and POST /api/submissions with authenticated
  identity from middleware and return `{data:{submissionId,status:'pending'}}`.
- Implement owner-only GET /api/submissions/:id (404 for other users), paginated
  GET /api/submissions with problem/language/status filters, sanitized result
  DTOs and `system_error` in OpenAPI/SPA.
- Coordinate result persistence and solved/attempted statistics with API-029 and
  API-043. Hidden test results expose only passed/failed.

Do not close #85 until the real API, worker and SPA work end to end and the
owner isolation, per-user limits and crash/retry paths pass integration tests.
