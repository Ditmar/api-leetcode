# API-031: durable code submissions

Part of #85. HTTP intake commits a pending submission and its outbox record
atomically. A separate worker relays confirmed RabbitMQ messages, evaluates the
stored source with API-044 and persists final owner-scoped results. Student code
never executes inside the API process or an HTTP request.

## Implemented flow

1. Authenticated POST /api/submissions/run or POST /api/submissions validates the
   payload and returns 202 only after both database records commit. A PostgreSQL
   advisory lock enforces three pending jobs and ten requests/minute per user,
   using database time. Storage failure rolls back the complete intake.
2. The relay locks one eligible outbox row with FOR UPDATE SKIP LOCKED, publishes
   a persistent {jobId} message and marks publishedAt only after broker confirmation.
   No source, user identity or private cases enter the message. A crash between
   confirmation and marking can duplicate delivery but cannot lose the DB job.
3. The consumer validates the message, loads the source/mode from the database,
   claims a fenced 90-second lease and marks the submission running. Execution
   holds no database transaction or row lock. Heartbeats renew every 20 seconds.
4. API-044 loads visible cases for run and all cases for submit, constructs the
   JavaScript/Python wrapper and compares outside the executor. Expected answers
   never enter the running program. Production uses API-030 PistonCodeRunner.
5. Result, score, counters and completedAt commit in one transaction only if the
   claim token still owns an unexpired lease. Only then does the consumer ack.
   Redelivery returns the already-completed result without another execution or
   counter increment. An expired worker cannot overwrite a reclaimed job.

Expired leases are republished. Unclaimed, already-published durable messages are
not repeatedly duplicated while waiting in the broker. Infrastructure failures
return to pending with durable one/two-second backoff and the same jobId. After
three claimed attempts they become system_error with no fabricated score or
partial case results. A previously crashed fourth claim finalizes system_error
without executing again. Malformed messages go to the dedicated dead-letter queue.

The supervisor reconnects after broker failure. During a database outage it keeps
valid broker deliveries unacknowledged and retries storage every two seconds,
without churning connections or consuming the quorum delivery limit. Shutdown stops intake
from the broker, cancels scheduling of additional cases and drains active work
before disconnecting Prisma. The job deadline is 60 seconds; an already-running
Piston request may take up to its configured request timeout to return. Cancellation
prevents further cases. Lease renewal failure cancels work; fenced commits and
lease recovery remain authoritative if the process dies abruptly.

## Routes and privacy

- GET /api/submissions/:id queries only the JWT owner. Missing, malformed and
  foreign identifiers share the same 404 response.
- GET /api/submissions returns own submit history with bounded pagination and
  problemId/language/status filters. Practice runs stay out of history.
- /api/users/:id/submissions accepts only the authenticated user.
- Results use explicit DTOs. Hidden or unknown cases expose only passed. Visible
  cases include input, expected/actual output and bounded stdout. Visibility is
  read from current problem metadata rather than worker JSON flags.
- JavaScript/Python function submissions are implemented. Known but unimplemented
  Java/C++ function runtimes are rejected with 400 UNSUPPORTED_LANGUAGE before
  writing a job. History can still filter older language records.
- Invalid input returns 400, unavailable/missing problems 404, per-user limits 429
  with Retry-After: 60, and disabled/unavailable intake 503.

Only completed submit verdicts affect acceptance counters. Practice runs and
system_error do not. Solved/attempted statistics count distinct active problems,
exclude pending/running/system_error and do not count a solved problem as attempted.
Runtime/memory remain absent when the evaluator has no measured values; no fixed
fake metrics are introduced.

## Separate deployment gates

The committed default CODE_EXECUTION_QUEUE_ENABLED=false leaves HTTP intake off.
The worker additionally requires CODE_EXECUTION_WORKER_ENABLED=true, RABBITMQ_URL
and an optional SUBMISSION_QUEUE_NAME (default leetcode.submissions.v1). Its queue
and .dead companion are durable quorum queues. A worker starts only with explicit
activation, valid AMQP configuration and successful Piston runtime validation.

Apply all Prisma migrations using the normal deployment pipeline, build, and run

`npm run worker:submissions` as a separate process with the API's required database
and configuration environment. Configure Piston's URL, token and supported runtime
versions; configure broker permissions for the dedicated queues. The worker loads
its existing shared API-030 configuration. No deployment configuration, secrets,
queue gate or production process was changed by this development work.

Migration 20261206000000_submission_worker_leases adds nullable claim/lease/completion
fields, the next-attempt timestamp and a recovery index. Existing unpublished
outbox records remain eligible. The worker does not register the legacy in-memory
queue or DefaultExecutionWorker.

## Verification

CI creates separate api031_test, api044_test and api031_worker_test databases,
applies migrations, starts pinned RabbitMQ and executes real JavaScript/Python
containers. No fixture falls back to application DATABASE_URL. Only the exact
fixture UUIDs and unique test queue names are cleaned up.

For a local run, point these variables at the corresponding disposable local
PostgreSQL databases, all migrated with `prisma migrate deploy`:

```sh
SUBMISSION_TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:55431/api031_test
HARNESS_TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:55431/api044_test
SUBMISSION_WORKER_TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:55431/api031_worker_test
RABBIT_TEST_URL=amqp://test:test@127.0.0.1:56731
RUN_HARNESS_DOCKER_TESTS=1
```

Export these variables in the shell, then run npm test, npm run build,
`npx tsc --noEmit -p test/tsconfig.json`, and `node --test scripts/config.test.cjs`.
The pinned runtime image commands are documented in ADR-006. The Docker runner is
test support only; production does not import it.

The worker suite covers real authenticated HTTP → RabbitMQ → isolated execution
→ persisted private result, duplicate delivery, lost confirmation markers, stale
leases, durable retry/exhaustion, clean cancellation, example-only runs, Python,
malformed-message dead lettering, unsupported languages and unique statistics.
The original intake suite covers concurrent limits, rollback and ownership.

The opt-in broker restart test must run alone. With RABBIT_TEST_RESTART=1 and
RABBIT_TEST_URL exactly on 127.0.0.1:56731, run

`npx vitest run test/submissions/broker-restart.test.ts`. It restarts only the named
disposable container samira-api031-test-rabbit and verifies that a confirmed
persistent message survives. This check passed locally; CI skips the destructive
restart test while executing the normal broker integration tests.

Reliability semantics follow [RabbitMQ confirmations and acknowledgements](https://www.rabbitmq.com/docs/confirms)
and the [amqplib channel API](https://amqp-node.github.io/amqplib/channel_api.html).

## Integration boundaries before release

- API-044 #166 and API-030 #120 are included with their original authorship. The
  worker bridge is part of API-031 integration; it does not claim completion or
  reassignment of another contributor's API-043 ticket.
- Marco's #164 uses in-process Python execution and legacy stdin/stdout fixtures.
  This implementation selects the durable queue path rather than registering that
  local worker. Its separate API-027 seed is not imported or overwritten.
- API-029's current branch uses JSON input/expectedOutput, outputTolerance,
  ignoreOrder, publication flags and relational tags. This branch preserves legacy
  text plus additive functionInput/functionExpected and different comparison-field
  names. Reconcile that schema deliberately before merging both; do not guess or
  cast old problem data. Existing counter column names agree.
- The current SPA submission service still types problemId as a number, expects
  full fields for hidden tests and lacks a system_error enum member. It must use
  UUIDs and the explicit redacted result union before the complete SPA flow can
  be claimed. The public API contract is documented in OpenAPI.
- Target-environment Piston, broker, migration and full SPA-to-worker checks remain
  required before enabling intake. Local Docker evidence does not verify a live
  Piston deployment. Keep the PR Draft while these cross-repository gaps remain.
