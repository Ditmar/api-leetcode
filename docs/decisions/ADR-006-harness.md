# ADR-006: function wrappers and external comparison (API-044)

## Decision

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

Migration `20261203010000_function_harness_cases` is additive. Problem gets a
nullable function name and comparison settings; TestCase gets a JSON argument
list and JSON expected value. Legacy text columns are retained without casting
or rewriting. A database constraint requires the JSON fields as a pair and an
array of arguments, permitting JSON null as an expected value while rejecting
SQL NULL in a configured pair. Existing unconfigured problems fail closed in
the worker reader instead of being guessed as function problems.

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

## Integration still required before closing #98

- Reconcile these additive fields with API-029's ongoing problem work before
  merging; old text records remain intact and are never guessed as JSON.
- `CodeRunnerHarnessAdapter` bridges API-030's CodeRunner contract (PR #120)
  to `HarnessRunner`, forwarding compile/run/memory/output limits. The subset
  is structural so this draft compiles before #120 lands. Replace its local
  type with the canonical import after that merge. The actual Piston adapter
  still supplies isolation, streaming bounds and runtime validation.
- API-043 calls `GradeSolution` from the durable worker, persists results and
  applies its verdict precedence. Do not call this from an HTTP request.
- Verify the three stored function-style problems against real Piston after
  API-030 lands. Local trusted fixture execution does not prove production
  isolation, runtime availability or deployment readiness.

This is a dependency-independent foundation, **Part of #98**, not a completed
deployment or a claim that all ticket acceptance criteria are satisfied.
