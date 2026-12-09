# API-044 review guide

Ticket: https://github.com/Ditmar/api-leetcode/issues/98
Harness PR: https://github.com/Ditmar/api-leetcode/pull/166
Combined worker / canonical problem integration:
https://github.com/Ditmar/api-leetcode/pull/167

## Acceptance evidence

| Requirement                                                         | Implementation / automated evidence                                                                                                                                                                                              |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Choose and document the execution interface                         | ADR-006 compares full programs with function wrappers and chooses wrappers for JS/Python.                                                                                                                                        |
| JSON arguments, named function, fresh result markers                | `build-program.ts`; `harness.test.ts` checks input validation and independent random markers.                                                                                                                                    |
| Three seeded problems in both languages                             | `stored-harness.postgres.test.ts` executes Two Sum, Reverse Array and Palindrome from actual PostgreSQL cases in JS and Python.                                                                                                  |
| Wrong answers identify failed visible cases                         | `GradeSolution` / `GradeStoredSolution`; harness and stored-case tests check verdicts, result values and stable test IDs.                                                                                                        |
| Compare outside the sandbox; expected answers never enter execution | Only source and arguments go to the runner; stored-case tests inspect runner requests.                                                                                                                                           |
| JSON equality, tolerance, optional unordered output                 | `compare.ts`; tests cover object keys, types, duplicate multiplicity, nested order, ambiguous tolerance and bounded matching work.                                                                                               |
| Student prints and forged markers cannot override comparison        | Harness and real-isolation suites cover prints, fake markers, exceptions, syntax errors and missing returns. JS/Python interpreter syntax failures are `runtime_error`; explicit runner compile failures map to `compile_error`. |
| Bounded execution and diagnostics                                   | Real Docker tests cover infinite loops, output floods and isolation. Failure-diagnostic tests check the 4 KiB UTF-8 cap and print-before-crash behavior.                                                                         |
| Hidden cases expose only pass/fail                                  | Grader redacts before persistence. Stored results add only stable testCaseId; hidden input, expected/actual values and stdout are omitted.                                                                                       |

## Reproduce

Use Node 22.20 or later, generated Prisma client and an isolated local PostgreSQL
database named `api044_test`. Apply this branch's migrations there. The ordinary
suite also covers the inherited API-030 adapter. Pull the two pinned runtime
images listed in ADR-006, then run (POSIX shell syntax):

```sh
DATABASE_URL=postgresql://test:test@127.0.0.1:5432/api044_test npx prisma migrate deploy
RUN_HARNESS_DOCKER_TESTS=1 HARNESS_TEST_DATABASE_URL=postgresql://test:test@127.0.0.1:5432/api044_test npm test
npm run build
npx tsc --noEmit -p test/tsconfig.json
node --test scripts/config.test.cjs
```

These credentials identify disposable local fixtures, not a shared deployment.
The suite checks that HARNESS_TEST_DATABASE_URL targets localhost/api044_test.
Docker is test support; production uses PistonCodeRunner. Do not run the explicit
seed command against a shared database just to review this PR.

## Integration and deployment boundaries

- This standalone branch uses additive function columns and preserves existing
  text cases. API-029 PR #172 has a canonical JSON/publication model. Companion
  #167 contains their reconciliation, upgrade regression and published-only
  worker reader. These adaptations must stay together when integrating; merging
  #166 by itself is not evidence that the canonical API-029 flow is deployed.
- The durable worker integration is verified in #167; this PR exports the grader
  composition and does not execute student code in the HTTP process.
- API-030 PR #120 is included at a07b31e and still requires maintainer review.
  Its missing real-Piston evidence is not replaced by Docker fixture results.
- Target-environment Piston runtimes, queue and migrations must be validated
  before execution is enabled. No Piston access or deployment is claimed here.
- Requesting review is separate from approval, merging and closing the ticket.
  Keep #98 open until its integrated acceptance criteria are accepted.
