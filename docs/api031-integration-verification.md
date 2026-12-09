# API-031 / API-029 integration verification

Verified locally on 2026-12-06. API-029 branch `feature/api-leetcode-83` is incorporated into API-031 with its original commit history.

## Result

The worker reads the canonical API-029 JSON cases and comparison settings. Only published, active problems can enter the queue. Practice runs, pending jobs and infrastructure failures do not change solved/attempted status. Public history preserves private-case redaction.

The SPA companion uses UUID routes and display numbers, the shared CodeMirror editor, real asynchronous Run/Submit, recoverable polling and owner-scoped paginated history. It supports configured JavaScript/Python starters; unsupported function languages are not offered. Its mobile panels retain the active editor when changing tabs or viewport.

## Evidence

- API unit/PostgreSQL/real RabbitMQ/isolated-runtime suites: 189 passed across 25 files; the separately opt-in broker-restart test is skipped in the ordinary run.
- HTTP integration suite: 116 passed. Six inherited expected-failure tests document other modules' existing bugs; none is an API-031 submission test.
- API build, test TypeScript check, ESLint and 14 compiled configuration tests passed.
- Fresh migrations applied successfully. A separate transactional-schema regression test upgrades baseline/API-044 data and proves JSON null, explicitly configured arguments, comparison settings, relational tags and unchanged legacy strings.
- SPA: 643 tests passed across 72 files; application/test TypeScript checks, ESLint and production build passed.
- Browser: real synthetic-account sign-in; UUID list-to-detail navigation; edited JavaScript Run accepted with only the public example; JavaScript and Python Submit accepted with a pass/fail-only private case; history persisted after reload and retained both submissions while excluding runs; draft preserved after reload; mobile execution completed after switching away from and back to the Code tab.
- Browser testing found and fixed a duplicate `/api/api` prefix in server-side requests when API_BASE_URL already included `/api`. Three regression tests cover the accepted origin forms.

## Reproduction

### Swagger contract follow-up

`/docs` reads the static `openapi.yaml`. Its API-031 operations now document
durable `202/pending` acceptance, visible-example Run, owner-only result reads,
paginated submit history (including the compatibility user route), rate limits,
disabled-queue `503` and hidden-case pass/fail-only results. The old synchronous
`201` response, underscore-prefixed submission entity and foreign-owner `403`
have been removed from those operations. Other modules' OpenAPI contracts are
outside this follow-up.

The authenticated HTTP regression suite checks that the static document includes
the actual Run/Submit response statuses, the owner-scoped `404` contracts and the
paginated response schema. Validate the document as described in the README and
run `npx vitest run test/submissions/queued-submissions.http.test.ts`.

### Local integration reproduction

Use the isolated PostgreSQL/RabbitMQ databases described in `submission-intake.md`. Run `npm test`, `npm run test:integration`, `npm run build`, `npx tsc --noEmit -p test/tsconfig.json` and `npm run test:config` with the documented disposable database URLs. Integration tests refuse any target other than local `leetcode_test`.

For the browser fixture, build this API, use the disposable local `api031_worker_test` database on port 55431, and start `scripts/local-submission-browser.cjs` with NODE_ENV=test, CODE_EXECUTION_QUEUE_ENABLED=true, RUN_HARNESS_DOCKER_TESTS=1 and DATABASE_URL=postgresql://test:test@127.0.0.1:55431/api031_worker_test. It uses only the local broker on port 56731, creates a synthetic account and the three reserved harness fixtures, and listens on 127.0.0.1:3211. It refuses existing fixture IDs. Point the SPA's API_BASE_URL at http://127.0.0.1:3211 and run it locally. Stop with Ctrl+C in an interactive terminal, or create `tmp/api031-browser.stop`. The fixture drains execution and removes its account, problems and broker queues. Remove that stop marker before another run.

## Deployment gate

The browser fixture uses real restricted Docker runtimes through the CodeRunner port. It does not verify the configured Piston deployment. Before enabling execution in ppd, a maintainer must verify Piston runtimes, broker connectivity and migrations there. Both production execution flags remain disabled by default. No PR was merged and no deployment configuration was changed.

## Review readiness and acceptance map

Review backend #167 together with interface Ditmar/leetcode-spa#501. Ready for
review means the implementation and local evidence can be assessed; it does not
claim approval, a merge, or permission to enable execution in ppd.

| Ticket requirement                                       | Implementation and evidence                                                                                                                                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Separate code-submission model                           | CodeSubmission and durable SubmissionJob; migrations retain the company-test Submission model.                                                                                                                                 |
| Run public examples without adding to submission history | Mode-specific intake and canonical case reader; PostgreSQL/worker and HTTP tests cover examples, history and counters. A queued run has an internal row for polling/recovery but is excluded from submit history and progress. |
| Submit all cases and return 202/pending                  | Atomic intake/outbox, real RabbitMQ consumer and external grader; worker tests execute actual JS/Python and persist final results.                                                                                             |
| Owner-only reads with foreign-owner 404                  | QueuedSubmissionsController and PrismaQueuedSubmissionStore; authenticated HTTP and database tests cover ownership and malformed IDs.                                                                                          |
| Filters and pagination                                   | Validated problemId/language/status/page/limit; HTTP tests and owner history UI.                                                                                                                                               |
| Hidden cases reveal only pass/fail                       | Worker strips private fields before storage; API rechecks current database visibility; interface validates and labels private rows.                                                                                            |
| Per-user limits and bounded pending work                 | Database advisory locks enforce ten/minute and three pending; concurrent intake, rollback and HTTP tests.                                                                                                                      |
| Solved/attempted progress                                | Final submit verdicts only; real database tests exclude runs, pending and system_error and avoid counting solved problems twice.                                                                                               |
| IDs-only queue, retries and system_error                 | Confirmed persistent jobId messages, fenced claims, retry/exhaustion, duplicate delivery and dead-letter tests. Owner UI handles final system_error and recoverable polling.                                                   |

The API response normalizes absent public actualOutput to an empty string for
execution failures. This matches the SPA's strict public-result schema; no
expected or actual value is invented for hidden rows. Failure diagnostics remain
bounded and do not affect verdicts.

### Integration order

API-044 #166 exports the standalone harness. This branch already includes its
functional fixes through 8ce9e6b and API-029 #172 at aaf0e40 with original history;
the API-029 canonical schema reconciliation lives here. The later API-044 review
documentation commit is documentation only. Keep the reconciled migration,
published-only reader and canonical seed together when resolving merge order.
Deploy the backend contract before the companion SPA. Keep ticket #85 open until
both PRs and integrated acceptance are accepted. API-030 #120 still has its own
requested-changes review; no approval of that dependency is implied.

### Target-environment evidence still needed

After access is granted, record the tested commit and environment, configured
JavaScript/Python runtimes, successful runtime validation, migration status and
worker/broker connectivity. Use a designated test account/problem to demonstrate
Run, Submit, persisted owner history and hidden-case redaction through Piston.
Record observed errors/timeouts and recovery without claiming local Docker
results as Piston evidence. Coordinate any execution-flag change with the
maintainer; defaults remain disabled until the environment check is accepted.
