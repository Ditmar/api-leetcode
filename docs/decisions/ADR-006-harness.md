# ADR-006: function wrappers and external comparison (API-044)

## Decision

Option A accepts a complete stdin/stdout program and works across languages with
less wrapper code. Option B reads JSON arguments and invokes the named function,
matching the SPA starter code. We choose B for JavaScript/Python; other function
languages are rejected until implemented, without an implicit full-program fallback.

JavaScript and Python submissions implement the named function in the starter
code. A wrapper reads a JSON list of arguments from stdin, calls the function,
and emits one JSON result between fresh, cryptographically random markers per
test. Full stdin/stdout programs are deferred for other languages; they are not
silently treated as function submissions.

`GradeSolution` runs in the worker and compares outside the isolated runner.
Only source and arguments enter `HarnessRunner`. Expected answers never enter
the generated source or stdin. A marker is framing, not an authorization secret:
student code can inspect its own source. Fabricating an actual result cannot
bypass comparison with the expected output held by the worker. Missing,
duplicated, malformed, oversized and nonzero-exit results never pass.

## Comparison

JSON types must match; object key order does not matter. Arrays are ordered by
default. `unordered` treats only the outer result as a multiset, preserving
duplicates and nested array order. Absolute `numberTolerance` defaults to zero
and must be finite and nonnegative. Matching uses bipartite matching so tolerance
ranges do not make a greedy algorithm reject a valid pairing. Maximum nesting is
64; unordered results are limited to 1000 items. A shared 2,000,000-step work
budget bounds pathological matching on the worker itself. Exceeding that budget
rejects the case as `runtime_error`; problem authors must keep expected result
shapes within these documented limits.

Source is bounded to 20000 UTF-8 bytes, argument input to 64 KiB, runner output to
64 KiB (stdout plus stderr), visible diagnostic stdout to 4 KiB and a request to
100 tests. API-030 must enforce output/time/resource limits while streaming,
before buffering, and isolate all execution. This module never runs student code
on the API host. Transport failures are `system_error`; timeouts are
`time_limit_exceeded`; runner compilation failures are `compile_error`; abnormal
execution or invalid output is `runtime_error`. Other mismatches are
`wrong_answer`. Hidden-case responses contain only `passed`.

## Persisted cases and seed

Migration `20261203010000_function_harness_cases` originally added explicit
JSON function arguments beside legacy text. On the API-031 integration branch,
API-029's migration moves input/expectedOutput to JSONB and relational tags.
The follow-up `20261206010000_canonical_function_cases` promotes only explicitly
configured old function arguments and comparison rules; ordinary text remains
JSON strings. Old additive columns remain for compatibility. New seeds and worker
reads use the canonical input/expectedOutput, outputTolerance and ignoreOrder.

`PrismaHarnessProblemSource` is worker-only: run loads examples, submit loads all
cases, and neither loads inactive problems. `GradeStoredSolution` combines this
source with the grader and emits persisted result DTOs keyed by testCaseId.
Hidden outputs and diagnostics are omitted before persistence; API-031 checks
visibility again using its own database metadata.

After applying migrations and generating Prisma, `npm run db:seed:harness`
explicitly creates three function-style problems (Two Sum, Reverse Array,
Palindrome), two cases per problem and JS/Python starter code. IDs are stable;
repeat seeding does not duplicate or overwrite edits. Reserved-ID collisions
with other content abort the transaction. This command is never run at startup
or silently against a deployed environment.

The PostgreSQL integration suite requires `HARNESS_TEST_DATABASE_URL` pointing
only to a local database named `api044_test`. CI provisions this separately from
`api031_test` so the two suites cannot race on fixtures. It checks seed
idempotency, real stored cases with JS/Python trusted fixture solutions,
run/submit visibility, wrong answers, JSON null, invalid field pairs, preservation
of legacy text and exclusion of expected answers from runner requests.
The same CI setup is kept in #166 and #167 to avoid conflicting DB test wiring.

## Integrated executor and reproducible isolation checks

API-030 PR #120 (a07b31e) is now included through its original branch history.
CodeRunnerHarnessAdapter imports the canonical CodeRunner port rather than a
locally duplicated contract. createStoredSolutionGrader composes the persisted
problem reader, wrapper/comparator and real PistonCodeRunner for API-043's worker.
It is intentionally not registered as synchronous HTTP execution. The caller owns
job claiming, final result persistence and crash/retry handling.

The full suite can execute its fixed function fixtures in actual restricted
containers rather than the host interpreters. Set RUN_HARNESS_DOCKER_TESTS=1 and
HARNESS_TEST_DATABASE_URL to the isolated local api044_test database. Pull these
pinned official runtime images first:

```sh
docker pull node@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694
docker pull python@sha256:9ef1a599f863231c3d91e941389bfdc4a2d6070557243d54df1a4e57015b960e
RUN_HARNESS_DOCKER_TESTS=1 HARNESS_TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:5432/api044_test npm test
```

CI provisions/migrates the isolated database, pulls those exact images and enables
this path. The standalone harness suite passed all 139 tests across 18 files, including
both stored cases for each of the three problems in both languages. Separate
checks verify prints, fake markers, wrong answers, exceptions, syntax errors,
infinite loops, bounded streaming output, non-root execution, a read-only root
filesystem and no network connectivity. Hidden results remain redacted.

The Docker test adapter forwards memory limits, bounds stdout+stderr while reading,
removes each exact generated container and limits wall time to the requested run
budget plus two seconds for Docker startup. It has no host mounts, no network,
no capabilities, no new privileges, 32 processes, one CPU and a 16 MiB tmpfs.
It is test support only. Production still uses API-030's PistonCodeRunner and its
configured runtime versions. This evidence proves actual isolated execution and
the shared port integration; it does not verify the target Piston deployment.

The API-031 integration branch includes the durable worker and API-029 schema
reconciliation. The canonical worker reads JSON argument arrays and expected values,
outputTolerance and ignoreOrder. Legacy fields remain solely for upgrades. Configured
Piston must still be checked in the target environment before enabling execution.
No queue/release gate or deployment setting was enabled.

## API-031 worker integration

The companion feature/api-leetcode-85 branch composes this grader in a durable
RabbitMQ worker with fenced database leases, retry/backoff, transactional result
persistence and owner-scoped reads. Its real-broker/real-database integration uses
actual isolated JavaScript/Python execution. Cancellation stops scheduling new
cases at worker shutdown/deadline. See docs/submission-intake.md on that combined
branch for deployment gates and canonical API-029 compatibility details.

## Diagnostics when execution fails

Visible cases retain up to 4 KiB of captured student stdout even if execution
crashes, times out or exceeds the output limit. A partial final UTF-8 character
is omitted. Verdicts remain based on execution and external comparison, never
on diagnostic text. Hidden cases still return only pass/fail. Real isolated
JavaScript/Python regressions cover printing before an exception; additional
checks cover timeout/output failure, size bounds, valid UTF-8 and private redaction.

## Non-JSON return values

JavaScript wrappers reject non-finite numbers (`NaN`, `Infinity`, `-Infinity`)
and undefined/function/symbol values, including nested array and object values.
They are execution errors, not JSON null or omitted object properties. This
prevents JSON.stringify coercion from accepting an invalid solution and matches
Python's rejection of non-finite values with allow_nan=False. Actual JSON null,
finite numbers and nested valid JSON remain supported. Comparison still runs
outside the sandbox; no expected answer is passed to the wrapper.
