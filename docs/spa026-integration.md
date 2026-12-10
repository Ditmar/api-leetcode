# SPA-026 backend integration

This integration preserves the API-033 (#144), API-015 (#158) and API-030 (#120)
branches and reconciles their session, selection and execution contracts for
Ditmar/leetcode-spa#401. It is a companion to SPA PR #498, not a replacement for
reviewing the original dependency PRs.

## Catalog company filter

GET /api/tests adds a companies array with id/name for every company with an active
test, ordered by name then id. This metadata is independent of pagination, search,
difficulty and the selected company. Companies with only inactive tests or no tests
are excluded. It does not include exam answers or additional company fields.
The SPA uses these choices directly, so a company on another page remains selectable.
A real PostgreSQL/HTTP regression checks an off-page company, duplicate membership,
inactive/empty companies, a filtered catalog and an empty search result. Existing
clients may ignore the additive companies field; deploy this API contract before
the updated SPA.

## Contract and persistence

Authenticated start is atomic per test/user using a transaction and advisory lock.
Concurrent or retried starts return the existing unsubmitted session, including an
expired session awaiting finalization. A new attempt cannot bypass that closure.
Session reads accept an optional sessionId, enforce ownership and restore canonical
selectedOptions arrays. SINGLE and MULTIPLE options use normalized exact IDs.
Closed bound sessions return completedSubmissionId for persisted result recovery.

Answers and completion share the session row lock. All selections validate before
writes; choices use exact-set grading. Submit retries return the existing result,
including concurrent requests. Empty attempts receive zero points. After expiry,
only answers already committed by autosave are graded; late request answers are
ignored. Private questions/correct answers remain behind owner-scoped result reads.

Every 10 seconds the server checks at most five expired active sessions against
the database clock. Closure uses the same transactional submit path. Failed grading
keeps the session and answers and sets a durable 60-second retry time. Multiple
API processes may see the same row; row locking and the unique submission prevent
duplicate results. Session-lock transactions have a 60-second timeout.

## Programming grading

Production uses the existing API-030 PistonCodeRunner; configure PISTON_URL,
PISTON_LANGUAGE_MAP and the optional token in the deployment environment. Use
PISTON_REQUIRED=true where startup must verify the execution service. Apply
`npx prisma migrate deploy` before starting the new API. The new migration adds
only the nullable grading_retry_at field and its index.

Questions use complete programs: stdin is the case input and stdout is compared
with the private expectedOutput. Function-style harness questions require a
separate adapter and must not be published using this contract. Expected outputs
never enter the executor. CRLF and trailing newlines are normalized; other output
is exact. All cases must pass for the question's full points. Wrong output,
compilation/runtime errors and execution limits fail the answer; infrastructure
failures return 503 and leave the attempt retryable.

Limits: 100 cases, 64 KiB input/output per case, 128 MiB memory, 10-second compile
limit and 0.1–5-second run limit (question timeLimit, default two seconds). Grading
checks a 40-second per-question budget before each case. The transaction timeout
also bounds the complete exam operation; long exams can need asynchronous grading
in a future extension. Supported runtime versions must exist on the configured
Piston service. This work does not deploy or expose an executor.

## Verification

Use a disposable local PostgreSQL database named api_spa026_test:

```sh
DATABASE_URL=postgresql://test:test@127.0.0.1:5432/api_spa026_test npx prisma migrate deploy
COMPANY_TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:5432/api_spa026_test npm test
npm run build
npx tsc --noEmit -p test/tsconfig.json
node --test scripts/config.test.cjs
```

The fixture refuses other hostnames/databases and cleans only its own UUID records.
CI provisions this isolated PostgreSQL service. The separate historic API-015
fixture tests remain opt-in through their own database setting.

With Docker available, RUN_COMPANY_DOCKER_TESTS=1 additionally executes real
JavaScript and Python programs using pinned official containers. The test adapter
runs without network, capabilities, writable root or root user, and has CPU,
memory, process and wall-time limits. It is not used by production. A full browser
run against this API and database verified start, selections, actual CodeMirror
editing, autosave, reopening, submission and persisted 6/6 result. This proves the
CodeRunner integration, not the target deployment's Piston configuration.

For a temporary local browser fixture, COMPANY_LOCAL_E2E=1 and the isolated database
URL enable test/tests/support/company-local-server.ts with ts-node/register and
tsconfig-paths/register. It binds 127.0.0.1:3211, prints synthetic login credentials
and removes its fixture on shutdown. The SPA can use this local API with its start
gate enabled only in that process. Never enable this fixture in deployment.

## Review correction: grading outside the transaction (2026-12-09)

Rebased on API next 3239250 without replaying the API-030 commits already merged
through #166. Retains the queued submission worker, canonical problem schema,
monitoring and course lessons from next.

Submit captures an owner-authorized snapshot under a short session lock, releases
the transaction, then calls the programming grader. A second short transaction
rechecks that the session is still open and that questions/saved answers still
match the snapshot before atomically saving grades and closing it. Concurrent
autosave invalidates a stale grade with a retryable 503 instead of overwriting
the newer answers. Concurrent completion returns the already persisted result.
Deadline handling uses the initial snapshot: late submissions grade only saved
answers; an on-time submission is not discarded merely because grading is slow.
Writable-session transaction timeout is back to 5 seconds.

Regression coverage includes grading with no transaction held, autosave changes,
concurrent completion, expiry while grading, and a real PostgreSQL connection pool
limited to one connection. CI now runs the company exam PostgreSQL and isolated
JavaScript/Python suites as well as the existing queue/worker tests.

API-033 #87 and API-015 #69 are included work. The maintainer still needs to
confirm merge coordination with #144/#158/#176. No dependency approval, target
Piston validation, deployment or execution-flag change is implied.

### Refresh after API-007

Rebased onto API next 4f657f7 (v0.2.0-rc.7). Session errors now extend the shared
AppError hierarchy and the tests controller reads typed status codes, preserving
API-007 while retaining private owner 404s, recovery, idempotency and grading
outside transactions. No execution flags or deployment configuration changed.
