# X-009 — Pre-release Security Review

**Date:** December 8, 2026
**Issue:** [X-009 #374](https://github.com/Ditmar/leetcode-spa/issues/374)
**Scope:** `api-leetcode`, `leetcode-spa`, `leetcode-cd`
**Status:** In progress — release security approval pending

## 1. Purpose

This review assesses the application's security posture before its first public release, focusing on authentication, authorization, dependency vulnerabilities, secrets, configuration, logging, CI security and untrusted code execution.

The review follows the [OWASP Top 10:2025](https://top10.owasp.org/2025/).

A passing automated test does not establish that the complete system is secure. Findings without sufficient evidence remain pending and are not considered accepted risks.

## 2. Verified API Results

| Check | Result |
|---|---|
| TypeScript compilation and application build | Passed |
| Vitest test suite | 81/81 passed (15 test files) |
| Configuration tests | 13/13 passed |
| DockerRunner security tests | 13/13 passed, included in the 81 Vitest tests |
| Production dependency audit | 4 findings: 4 high, 0 moderate, 0 critical |
| Production Swagger route | `/docs` returns HTTP 404 in the production-mode test |
| Real Docker sandbox testing | Not performed — Docker unavailable locally |

The DockerRunner tests simulate child processes. They validate application logic and Docker command construction, not actual container isolation. The 44 targeted security and submission tests listed in Section 8.4 are a subset of the 81 Vitest tests, not an additional 44 tests. These results were obtained from the complete local working tree; not all of the tested authentication changes and tests are staged for X-009.

## 3. OWASP Top 10:2025 Checklist

The statuses below are provisional. `Pending` indicates that the evidence is insufficient to assign a final `OK`, `fixed in ticket X`, or `risk accepted` status. Tested local mitigations and completed implementation tickets are documented as evidence, but are not treated as fully resolved release risks. No outstanding risk is accepted by this report.

| Category | Provisional status | Evidence and remaining work |
|---|---|---|
| A01 — Broken Access Control | **Pending — API-001 local mitigation tested, not included in staged X-009 changes** | JWT protection and session ownership checks passed locally. The relevant authentication code and tests are outside the staged X-009 changes; API-001 PR #155 and a broader authorization review remain pending. |
| A02 — Security Misconfiguration | **Pending — controls implemented (API-010 / X-009)** | API security configuration tests pass; production Swagger access test passes. Deployment settings and all three repositories require further review. |
| A03 — Software Supply Chain Failures | **Pending** | A local API dependency audit identified four high-severity findings. Dependency updates exist in the working tree but are not staged for X-009; cross-repository scanning remains incomplete. |
| A04 — Cryptographic Failures | **Pending** | Production configuration rejects missing or placeholder JWT secrets in tests. Historical-secret triage and production-secret rotation verification remain pending. |
| A05 — Injection | **Pending** | SQL injection, command injection and frontend injection paths require broader testing. Dependency changes in the local working tree have not been included in the staged X-009 changes. |
| A06 — Insecure Design | **Pending — local mitigation tested (X-009)** | DockerRunner now enforces restrictive execution parameters and bounded output in unit tests. Real sandbox isolation remains unverified. |
| A07 — Authentication Failures | **Pending** | Existing authentication tests pass. API-009 refresh-token changes have not been confirmed as merged. |
| A08 — Software or Data Integrity Failures | **Pending** | CD-002 is closed; deployment and workflow integrity require cross-repository review. |
| A09 — Security Logging and Alerting Failures | **Pending** | Structured API logging was integrated through PR #138. Sensitive-data redaction, log retention and security alerting remain to be verified. |
| A10 — Mishandling of Exceptional Conditions | **Pending — local mitigation tested (X-009)** | Unit tests cover Docker cleanup failure and unsafe runner configuration rejection. Real Docker failure and recovery scenarios remain untested. |

## 4. Access Control and IDOR

JWT authentication replacing the insecure client-supplied `x-user-id` header has been verified in the local working tree. However, these authentication changes are tracked separately under API-001 (PR #155) and are not included in the staged X-009 changes.

Local security tests cover unauthenticated, malformed-token, expired-token and spoofed-header requests. Additional tests verify that users cannot access sessions belonging to other users. These test files are not staged for the X-009 commit.

**Remaining:** Coordinate with the API-001 owner, verify integration of PR #155, and confirm that equivalent access-control protections apply to all relevant routes. Local test success is not evidence that the fix has been merged.

## 5. Dependency Security

**Remaining:** Assess the four unresolved high-severity Prisma findings, document their dependency paths, and define remediation owners. No risk acceptance has been granted.

The latest local production dependency audit reports four high-severity
vulnerabilities and no critical or moderate vulnerabilities. This audit reflects the
complete local working tree, including dependency changes that have not been
staged for X-009; the committed dependency state must be audited separately.

The findings originate from Prisma 6.19.0 and its transitive
dependencies, including `@prisma/config`, `deepmerge-ts`, and `effect`.

Although `prisma` is declared as a development dependency, it remains
present in the production dependency tree through `@prisma/client`.

The production Docker image also invokes `prisma migrate deploy`
during container startup.

The release workflow only builds and publishes the Docker image.
It does not deploy the application or provide production database
credentials. Moving database migrations into that workflow would
therefore be inappropriate.

Remediation requires a separately validated migration deployment
strategy or a tested dependency upgrade.

Status: Open.
Risk acceptance: Not granted.

The SPA and CD dependency audits have not yet been completed as part of this review.

## 6. Git History and Secrets

A preliminary Gitleaks scan of API Git history was performed.

Two generic-key findings were identified in historical documentation/test-related material. Their authenticity has not been conclusively established.

Historical configuration files, including `config/default.json`, must be checked for actual secrets rather than assuming all values are placeholders.

No real secret should be included in this document.

**Required before release:**

- Confirm whether historical findings contain real credentials.
- Rotate any real credential previously committed.
- Verify through authorized deployment owners that production secrets differ from all values stored in Git.
- Do not expose credential values in logs, pull requests or evidence files.

**Status:** Pending verification.

## 7. Security Headers, Rate Limiting and Logging

API-010, which addresses Helmet, CORS, rate limits and request limits, is closed.

The API configuration suite passes all 13 tests.

Structured request logging from PR #138 is included in the updated API baseline.

**Remaining:** Review effective production headers, rate-limit behavior, sensitive-data redaction and alerting. Do not assume that closing an implementation ticket constitutes a complete security audit.

## 8. Code Runner Security

### 8.1 Architecture

The API submissions flow currently instantiates `DefaultExecutionWorker`.

Non-empty code submissions are marked `pending`; this worker does not execute user code.

A separate `PythonExecutor` delegates execution to `DockerRunner`, but its integration into the production submissions flow has not been established.

### 8.2 Improvements implemented in X-009

Unit-tested improvements include:

- Dropping Linux capabilities with `--cap-drop=ALL`.
- Enforcing `no-new-privileges`.
- Rejecting unsafe execution configurations.
- Disabling container networking.
- Requiring read-only container root filesystems.
- Mounting the temporary `/workspace` bind directory as read-only (`:ro`), with a regression assertion checking the Docker command arguments.
- Enforcing positive CPU, memory, PID and timeout limits.
- Requiring a non-root numeric user.
- Limiting captured stdout and stderr to a combined 1 MiB.
- Assigning unique container names.
- Requesting container removal on timeout and output-limit violations.
- Reporting Docker cleanup failures instead of treating them as successful termination.

### 8.3 Required sandbox abuse tests

| Scenario | Current evidence |
|---|---|
| Infinite loop | Timeout cleanup behavior unit-tested; real execution pending |
| Fork bomb / process exhaustion | PID limit configured; real isolation test pending |
| Excessive output | 1 MiB combined capture limit unit-tested |
| Network access | `--network none` configured; real test pending |
| Host file access | Read-only root and `/workspace:ro` mount arguments unit-tested; real mount isolation pending |

The `/workspace` host bind mount is configured with `:ro` and checked by a unit-test assertion. Real Docker validation is still required to confirm mount isolation and that the non-root UID can read the temporary code file. The host workspace directory is removed in a `finally` block, but runtime permissions and cleanup behavior have not been integration-tested.

**Limitation:** Docker is not installed in the local test environment. Real isolation and cleanup behavior have not been demonstrated.

**Release decision:** Do not enable untrusted code execution publicly until the sandbox has passed controlled integration tests.

### 8.4 Automated Security Test Evidence

The following local automated tests were executed successfully during X-009:

| Test suite | Passed | Failed |
|---|---:|---:|
| JWT authentication and protected test routes | 18 | 0 |
| Session authorization and IDOR checks | 4 | 0 |
| Docker Runner security controls | 13 | 0 |
| Submission use cases | 8 | 0 |
| Production Swagger exposure | 1 | 0 |
| **Total** | **44** | **0** |

Additional validation results:

- TypeScript compilation: passed.
- Application build: passed.
- API configuration tests: 13 passed.
- General API test suite: 81 passed (including the 44 targeted tests above).
- ESLint with automatic line-ending handling: 0 errors and 7 warnings for explicit `any` usage. The standard local lint command still fails on Windows CRLF line endings.

**Limitations:**

- Docker Runner tests use automated simulations and do not prove real container isolation.
- API-001 authentication fixes passed local tests but are not staged as part of X-009 and are not yet merged (PR #155).
- API-009 refresh-token security remains an open dependency.
- The four high-severity Prisma dependency findings remain unresolved.
- Production secrets and real sandbox isolation require separate verification.

**Security conclusion:** Automated checks support the implemented mitigations, but they do not establish readiness for public release.

## 9. Dependency Tracking

| Dependency | Current status |
|---|---|
| API-001 — Replace fake authentication | Open; PR #155 pending |
| API-002 — Remove default secrets | Closed |
| API-009 — Refresh-token security | Open; PR #113 pending |
| API-010 — Security headers and rate limits | Closed |
| SPA-033 — Content sanitization and headers | Closed |
| CD-002 — Workflow shell injection | Closed |

Closed issues indicate completed project tracking items, not an automatic security approval.

## 10. Dependabot and CI

The API repository already includes Dependabot configuration for npm and GitHub Actions.

The API CI pipeline executes `npm audit --omit=dev`. The latest local audit of the working tree reports four high-severity findings involving Prisma and transitive dependencies. The audit result for the eventual committed dependency state still needs verification.

The audit step uses `continue-on-error: true`, so detected vulnerabilities do not automatically fail CI.

Cross-repository Dependabot work:

| Repository | Status |
|---|---|
| `api-leetcode` | Dependabot configured |
| `leetcode-spa` | Dependabot configuration prepared in PR #506 |
| `leetcode-cd` | Dependabot configuration prepared in PR #71 |

The SPA and CD pull requests are not yet merged. Their configurations must reach the appropriate default branches before activation can be confirmed.

**Acceptance criterion status:** Partially satisfied. Activation across all three repositories and unresolved vulnerability handling require follow-up.

## 11. Outstanding Release Risks

| Finding | Severity / priority | Status |
|---|---|---|
| Real code-runner isolation and container cleanup unverified | Potential P1; requires owner triage | Open |
| Four production dependency audit findings | Four high; impact requires assessment | Open |
| Historical secret findings not conclusively classified | Severity pending investigation | Open |
| Production-secret rotation and uniqueness not verified | Potential P1; requires owner verification | Open |
| API-001 and API-009 integration outstanding | Security dependency | Open |
| SPA and CD security checks incomplete | Scope gap | Open |
| Dependabot or equivalent not confirmed across three repositories | Acceptance criterion gap | Open |

No P0 or P1 finding is accepted by this document. Formal risk acceptance requires explicit review and approval by the responsible project owner.

## 12. Conclusion

The API review documented local authorization test evidence, dependency findings, production Swagger exposure controls and DockerRunner safeguards. The API-001 authorization implementation and related tests remain outside the staged X-009 changes.

The targeted security tests, TypeScript compilation, application build and configuration tests passed. The standard local lint command remains affected by Windows CRLF line endings; lint validation with automatic line-ending handling reported zero errors and seven warnings.

However, the full X-009 acceptance criteria have not yet been demonstrated. The public-release security decision remains pending until cross-repository checks, live sandbox tests, credential verification and high-priority risk resolution or formal acceptance are complete.

**Final status: In progress — not approved for public release.**
