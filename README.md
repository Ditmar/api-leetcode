# Express API with TypeScript

A basic REST API built with Express.js and TypeScript, configured with ESLint, Prettier, and Husky to maintain code quality.

## 🚀 Features

- **Express.js** - Fast and minimalist web framework
- **TypeScript** - Static typing for JavaScript
- **ESLint** - Static code analysis to identify problems
- **Prettier** - Automatic code formatter
- **Husky** - Git hooks to automate tasks before commits
- **Nodemon** - Automatic reload during development

## 📦 Installation

```bash
npm install
```

### 2. Configure environment variables

Create a `.env` file in the repository root.

Example development configuration:

```dotenv
PORT=3000
NODE_ENV=development
LOG_LEVEL=info

DATABASE_URL="postgresql://your_username:your_password@localhost:5432/leetcode_db"

JWT_SECRET="replace_with_a_long_random_access_token_secret"
JWT_ACCESS_TTL_SECONDS=900
JWT_REFRESH_TTL_SECONDS=604800
JWT_SALT_ROUNDS=10
```

Replace all example credentials and secrets with appropriate values for your environment.

Both token lifetimes are configured in seconds and must be positive integers. The API converts the refresh token lifetime to milliseconds when calculating its expiration date.

**Security:** Never commit `.env` files, passwords, or real authentication secrets to Git.

### 3. Start the local database

If you are using the PostgreSQL database provided by the repository, review:

```text
local-database/database.yaml
```

Configure `POSTGRES_USER` and `POSTGRES_PASSWORD` consistently with your `DATABASE_URL`.

Start the database:

```bash
# Development - Starts the server with automatic reload
npm run dev

# Build - Compiles TypeScript to JavaScript
npm run build

# Production - Runs the compiled version
npm start

# Linting - Analyzes code for problems
npm run lint

# Linting with automatic fixes
npm run lint:fix

# Format - Applies consistent code formatting
npm run format
```

## 🚀 Usage

### Development

```bash
npm run dev
```

By default, the API runs at:

```text
http://localhost:3000
```

The HTTP port can be changed through the `PORT` environment variable.

**Note:** Database connection and migration commands require an accessible PostgreSQL database. Unit tests using mocks or in-memory repositories may run without a database connection, depending on the test.

## Configuration

The application uses the `config` package to manage its settings.

Relevant configuration files:

- `config/default.json`: Default application settings.
- `config/custom-environment-variables.json`: Mapping between configuration properties and environment variables.
- `config/test.json`: Test-specific configuration.
- `prisma.config.ts`: Prisma configuration, including environment loading, schema location, migrations directory, and database connection settings.

### Environment Variables

The application recognizes the following 14 environment variables, as defined in `config/custom-environment-variables.json`.

| Variable | Description | Default in `config/default.json` |
| --- | --- | --- |
| `PORT` | HTTP server port. | `3000` |
| `NODE_ENV` | Application environment; controls whether Swagger UI is enabled. | `development` |
| `LOG_LEVEL` | Application logging level. | `info` |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma. | Not defined |
| `JWT_SECRET` | Secret used to sign JWT access tokens. | Not defined |
| `JWT_ACCESS_TTL_SECONDS` | Access token lifetime in seconds (15 minutes). | `900` |
| `JWT_SALT_ROUNDS` | Number of password hashing rounds. | `10` |
| `JWT_REFRESH_TTL_SECONDS` | Refresh token lifetime in seconds (7 days). | `604800` |
| `CORS_ORIGIN` | Allowed cross-origin request origin(s). | Not defined |
| `TRUST_PROXY` | Express trust proxy setting. | Not defined |
| `RATE_LIMIT_WINDOW_MS` | General rate-limit window in milliseconds. | Not defined |
| `RATE_LIMIT_MAX` | General request limit per rate-limit window. | Not defined |
| `AUTH_RATE_LIMIT_MAX` | Authentication request limit per rate-limit window. | Not defined |
| `REQUEST_TIMEOUT_MS` | Request timeout in milliseconds. | Not defined |

**Important:** `NODE_ENV` is mapped to `app.nodeEnv` by `config/custom-environment-variables.json`. Setting `NODE_ENV=production` prevents Swagger UI from being registered at `/docs`. The separate `ENV` variable is not used by this configuration.

"Not defined" means no value is provided in `config/default.json`; it does not imply that no other configuration source or runtime fallback exists. Check the validation and security configuration before deploying.

### Application Environments

- `development`: Human-readable logs and Swagger enabled.
- `test`: Test configuration with fake credentials.
- `production`: JSON logs, strict secret validation and Swagger disabled.

Docker uses `NODE_ENV=production` for both pre-production and production deployments.

### Production Security

The credentials in `.env.example` are intended exclusively for local development.

`JWT_SECRET` is required outside test mode. Production requires a unique secret of at least 32 characters and rejects known insecure values.

`DATABASE_URL` is required in production.

Never reuse the example signing key or local database credentials in production.

Generate a unique signing secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Do not commit `.env` files or production secrets to the repository.

## API Documentation

The OpenAPI 3.0 specification is maintained in:

[`openapi.yaml`](./openapi.yaml)

In non-production environments, the interactive Swagger UI is available at:

```text
http://localhost:3000/docs
```

The documentation includes available endpoints, request parameters, request bodies, response schemas, status codes, and example payloads.

Swagger UI is not registered when `config.app.nodeEnv` is set to `production`. The documentation URL is `/docs` (previously `/api-docs`).

### API Endpoint Groups

| Module | Main Routes | Description |
| --- | --- | --- |
| Health | `/`, `/health`, `/health/live`, `/health/ready` | Application information, liveness, and readiness checks. |
| Authentication | `/api/auth` | User registration, login, token refresh, logout, and authenticated profile. |
| Problems | `/api/problems` | Coding problem listing, retrieval, and management. |
| Courses | `/api/courses` | Course retrieval and enrollment. |
| Contests | `/api/contests` | Contest retrieval, creation, and registration. |
| Tests | `/api/tests` | Test retrieval, session creation, and submission. |
| Submissions | `/api/submissions`, `/api/submissions/run`, `/api/submissions/{id}`, `/api/users/{id}/submissions` | Durable Run/Submit intake (`202/pending`), owner-only results and paginated submit history. |

### Production

```bash
npm run build
npm start
```

## 📁 Project Structure

```
hex/
├── src/
│   └── index.ts          # Main entry point
├── dist/                 # Compiled files (generated)
├── .husky/              # Git hooks
├── .gitignore           # Files ignored by Git
├── .npmrc               # Local npm configuration
├── .prettierrc          # Prettier configuration
├── .eslintrc.js         # ESLint configuration
├── nodemon.json         # Nodemon configuration
├── package.json         # Dependencies and scripts
├── tsconfig.json        # TypeScript configuration
└── README.md            # This file
```

## 🔧 Available Endpoints

### GET /

Basic test endpoint

```json
{
  "message": "API is working correctly! 🚀",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```


### GET /health/live

Checks whether the API process is running.

Returns HTTP 200:

```json
{
  "status": "OK",
  "uptime": 123.456
}
```

### GET /health/ready

Checks PostgreSQL availability using Prisma and SELECT 1.

Returns HTTP 200 when the database is available:

```json
{
  "status": "ready",
  "database": "connected"
}
```

Returns HTTP 503 when the database is unavailable:

```json
{
  "status": "unavailable",
  "database": "disconnected"
}
```


### Course lessons and progress

| Method | Route | Access | What it does |
| --- | --- | --- | --- |
| `GET` | `/api/courses/:id/lessons` | Token | An enrolled user gets every lesson in order. A user who is not enrolled gets only the first lesson (it is free). Each lesson has `completed` for the current user, and `meta` has `enrolled` and `totalLessons`. |
| `POST` | `/api/courses/:id/lessons/:lessonId/complete` | Token, enrolled | Marks the lesson as completed and returns the new progress. Completing the same lesson twice does not change the progress. |
| `GET` | `/api/courses/me/courses` | Token | Each course has `numberOfLessons`, `completedLessons` and `progressPercentage`. |

Errors: `400` for an invalid ID, `401` without a token, `403` when the user is not enrolled, `404` when the course (or the lesson in that course) does not exist or the course is inactive.

- `progressPercentage` is `completed lessons / lessons * 100`, rounded. It is `0` when the course has no lessons.
- `numberOfLessons` is not a column anymore: it is the real count of the course lessons, so it always matches them. A course without lessons has `numberOfLessons: 0`.
- Example data: `npm run db:seed:lessons` creates one course with four lessons. It can run many times. In production it only runs with `ALLOW_SEED=true`.

### Creating the first administrator

The API never creates administrators from a public route. Use `scripts/create-admin.ts` once.

`scripts/` is not inside the Docker image, so run it from a computer that has this repository and can reach the database (for ppd or prod, ask someone with access to that database).

Local:

```bash
ADMIN_NAME="Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="a-strong-password" npx ts-node scripts/create-admin.ts
```

ppd or prod (`NODE_ENV=production` blocks the script unless `ALLOW_SEED=true`):

```bash
DATABASE_URL="<ppd database url>" NODE_ENV=production ALLOW_SEED=true \
ADMIN_NAME="Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="a-strong-password" \
npx ts-node scripts/create-admin.ts
```

- Do not commit the database URL or the password.
- It does nothing if the administrator already exists, and it fails if another administrator or a normal user with that email exists.
- On Windows `cmd`, set each variable with `set NAME=value` on its own line before running the command.

## 📈 Monitoring

When production fails, look in this order:

1. **Sentry** (error tracking): every server error (HTTP 5xx) appears with the `request_id` tag. Use the request ID to find the same request in the logs. The API returns it in the `X-Request-Id` response header: it keeps the one the client sends (letters, numbers, `.`, `_` and `-`, up to 128 characters) or creates a new one.
2. **Logs**: search for `Slow request` (requests of `SLOW_REQUEST_MS` or more) and `Slow database query` (queries of `SLOW_QUERY_MS` or more). Both default to 1000 ms.
3. **Health endpoints**: `/health/live` and `/health/ready`.

### Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `SENTRY_DSN` | empty | Sentry project DSN. Empty turns error tracking off. |
| `SLOW_REQUEST_MS` | `1000` | Requests that take this long or more are logged as `Slow request`. |
| `SLOW_QUERY_MS` | `1000` | Database queries that take this long or more are logged as `Slow database query`. |

Only server errors (HTTP 5xx) are sent to Sentry. Before sending, the API removes request bodies, headers, cookies, query strings, users, breadcrumbs and the source lines of stack frames, and it filters keys such as `password`, `token`, `secret`, `authorization`, `cookie` and `code`. Slow query logs never include query parameters.

### Alerts

| Alert | Signal | Rule |
| --- | --- | --- |
| API down | `GET /health/live` | The check fails or does not answer 200 for 2 minutes. |
| Error rate high | Sentry | More than 10 server errors in 5 minutes. |
| Database not ready | `GET /health/ready` | It answers 503 for 2 minutes. |

These rules are defined here. They are created in Sentry and in the hosting uptime monitor, and the runbook (`CD-015`) says who receives them.


## 🛡️ Git Hooks

This project uses Husky to automatically run:

- **pre-commit**: Runs lint-staged which applies ESLint and Prettier to modified files

## 📝 Configuration

### ESLint

- Configured for TypeScript
- Strict rules enabled
- Prettier integration

### Prettier

- Semicolons required
- Single quotes
- Line width: 80 characters
- Tabs: 2 spaces

### TypeScript

- Target: ES2020
- Strict mode enabled
- Source maps enabled
- Type declarations generated

## 🧪 How to test

Tests use [Vitest](https://vitest.dev/) (and Supertest for route tests, once the app wiring from API-021 is ready).

### Requirements

- Node.js `>=22.20.0`
- `npm install` (no database or Docker is needed for `npm test`; the integration tests need PostgreSQL, see below)

### Scripts

```bash
# Run all tests once (used by CI)
npm test

# Watch mode while developing
npm run test:watch

# Run tests and print a coverage report for src/auth
npm run test:coverage
```

### Where the tests live

```
test/
├── tsconfig.json                 # Type-checking for tests (resolves @config)
└── auth/
    ├── domain/                   # Value objects: email, password
    ├── application/              # Use cases: signup, login
    └── helpers/                  # In-memory fakes (e.g. refresh token repository)
```

Follow the testing conventions already used by the repository.

Tests should cover the relevant business rules, expected results, and error conditions.
## Company test answers

After starting a company test, fetch its questions with
GET /api/tests/:id/questions?sessionId=<sessionId>. Each MCQ exposes selectionMode (SINGLE or
MULTIPLE) and the public option IDs. Submit answers to
POST /api/tests/:id/submit with the authenticated session ID:

    {
      "sessionId": "22222222-2222-4222-8222-222222222222",
      "answers": [
        {
          "questionId": "33333333-3333-4333-8333-333333333333",
          "selectedOptions": ["A", "C"]
        }
      ]
    }

SINGLE allows at most one selection. MULTIPLE accepts any subset of the
available options. IDs are trimmed and ASCII letters are uppercased. Other
characters are compared exactly. Blank, unknown or repeated
IDs after normalization return HTTP 400. An empty selection scores zero.
The order of IDs does not affect scoring. For a key of A and C, A alone scores
zero and A with C earns all the question's points.

During the transition, selectedOption is accepted as a one-element selection.
Sending both fields in the same answer returns HTTP 400. Programming answers
continue to use code and language.

When integrating API-014, pass selectedOptions and the grading result to the
transactional submission operation. When integrating API-033, align autosave,
session recovery and result reads with selectedOptions and selectionMode.

### Integration tests (API-024)

`test/integration/` calls the **real routes** (Supertest + `createApp` + `createContainer`) against a **real PostgreSQL**. They catch wrong status codes, wrong response shapes, missing migrations and access-control bugs.

```bash
# 1. A throwaway database (its name must contain "test": every file empties all tables)
docker run -d --name leetcode-test-db -p 5433:5432 \
  -e POSTGRES_USER=leetcode -e POSTGRES_PASSWORD=leetcode -e POSTGRES_DB=leetcode_test postgres:16

# 2. Run them (the global setup runs `prisma migrate deploy` first)
DATABASE_URL=postgresql://leetcode:leetcode@localhost:5433/leetcode_test npm run test:integration
```

- `npm test` does **not** run them (no database needed). CI runs them in the `integration` job with a Postgres service.
- Data comes from factories (`test/integration/support/factories.ts`), not from the seed, so each test creates only what it needs. Tables are emptied before every test.
- Rate limits are raised for this run (`RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`), because all requests come from one IP.
- `SKIP_MIGRATE=true` skips the migration step when the schema is already applied.

| File | Routes |
| :-- | :-- |
| `health.test.ts` | `/`, `/health`, `/health/live`, `/health/ready`, unknown routes |
| `auth.test.ts` | `/api/auth/signup`, `login`, `me`, `refresh`, `logout` |
| `courses.test.ts` | `/api/courses`, `/:id`, `/:id/enroll`, `/me/courses` |
| `tests.test.ts` | `/api/tests`, `/:id`, `/:id/start`, `/:id/questions`, `/:id/submit` |
| `problems.test.ts` | `/api/problems` (list, tags, stats, detail, slug, create, update, delete) |
| `contests.test.ts` | `/api/contests` (list, stats, detail, register, create) |
| `submissions.test.ts` | `/api/submissions`, `/:id`, `/api/users/:id/submissions` |

Every route has at least one success test and one failure test, and access control is checked. API-031 returns `404` for another user's submission or history so ownership is not disclosed; other modules retain their own access-error contracts.

**Known bugs** are written as `it.fails('KNOWN BUG <ticket>: …')`: the test describes the correct behavior and is expected to fail today. When the ticket is fixed, Vitest reports it as passing unexpectedly → remove `.fails`.

| Test | Today | Ticket |
| :-- | :-- | :-- |
| A refresh token cannot be used twice | `200` | API-009 |
| Enrolling in an unknown course → `404` | `500` | API-013 |
| Submitting a test twice → `409` without DB details | `400` + Prisma text | API-014 |
| `x-user-id` alone is not a login | `201` | API-001 |
| A normal user cannot create problems | `201` | API-026 |
| Empty contest body → `400` without DB details | `500` + Prisma text | API-008 |
| Unknown problem in a submission → `404` | `400` + Prisma text | API-031 |
| Submission JSON uses `id`, `status` (not `_id`) | `_id`, `_status`… | API-031 |


### 7. Run project checks

```bash
npm run lint
npm test
npm run build
```

Also validate the API specification:

## 🤝 Contributing

### ⚙️ Piston Code Executor & `wallTimeMs`

The API integrates with a self-hosted **Piston** instance via the `CodeRunner` port (`src/domain/code-runner/code-runner.interface.ts`) and `PistonCodeRunner` adapter (`src/infrastructure/code-runner/piston-code-runner.ts`).

- **Configuration Variables**: `PISTON_URL`, `PISTON_TOKEN`, `PISTON_COMPILE_TIMEOUT_MS`, `PISTON_RUN_TIMEOUT_MS`, `PISTON_MEMORY_LIMIT_BYTES`, `PISTON_MAX_OUTPUT_SIZE_BYTES`, `PISTON_MAX_CODE_SIZE_BYTES`, and `PISTON_LANGUAGE_MAP`.
- **Wall Time (`wallTimeMs`)**: Every `RunCodeResult` reports the `performance.now()` duration of the successful Piston attempt, including response reading and excluding failed attempts and retry backoff. See [`docs/code-runner.md`](./docs/code-runner.md) for architecture details and [`docs/piston-integration.md`](./docs/piston-integration.md) for the reproducible local procedure.


## Contribution and Release Workflow

## 📄 License

This project is under the ISC License.

## How it works the configuration

api-leetcode
| config
  | default.json  # Default Base configuration
  | custom-environment-variables.json
  | test.json # Test environment

The configuration files are managed using the `config` package. Each file corresponds to a specific environment:
## how decide the environment
the library config automatically detects the environment based on the `NODE_ENV` environment variable. If `NODE_ENV` is not set, it defaults to `default.json`.

🏷️ Versioning and Releases

This project uses release-it together with
Conventional Commits (angular preset) to automate versioning, changelog generation, and
Git tags.

Branch flow


next — integration branch where approved PRs are merged. Every push triggers
.github/workflows/release-next.yml, which automatically generates a release candidate
(x.y.z-rc.N) with its corresponding tag.
master — release branch. Merging next → master triggers
.github/workflows/release-master.yml, which generates the stable version (x.y.z),
its tag, and updates CHANGELOG.md.


PR → merge to next → automatic RC (0.1.0-rc.1, rc.2, ...)
                 ↓
        merge next → master → stable version (0.1.0) + CHANGELOG.md

How the version bump is calculated

The bump (major/minor/patch) is determined automatically from commit messages:

Commit prefixBumpfix:patchfeat:minorfeat!: / BREAKING CHANGEmajorchore:, docs:, refactor:, etc.no direct bump, but listed in the changelog

Avoiding duplicate tags/versions

Both workflows run git fetch --tags before executing release-it, and skip themselves
whenever the triggering commit is already a chore: release ... commit (this prevents an
infinite loop between the release commit and the pipeline itself).

Local commands

bashnpm run release:rc   # manually generate an RC (normally done by the pipeline on next)
npm run release      # manually generate a stable version (normally done by the pipeline on master)

Commit convention

feat(auth): add Google login
fix(api): fix timeout on submissions endpoint
chore: release v0.1.0
```

Release commits are generated automatically; do not create them manually.

## Deployment

The API can be deployed to a hosting environment that supports Node.js and provides access to a PostgreSQL database.

The following instructions describe a general production deployment process. Platform-specific configuration depends on the hosting provider.

### 1. Requirements

- Node.js 22.20.0 or later.
- npm.
- A PostgreSQL database accessible from the application.
- Secure environment variables for database access and JWT authentication.

### 2. Configure Environment Variables

Configure environment variables through the hosting provider's environment settings. The application recognizes the same 14 variables listed in the [Environment Variables](#environment-variables) table above; refer to that table for each variable's default in `config/default.json`.

For production, pay particular attention to:

- `NODE_ENV=production` to select the production application configuration and disable Swagger UI.
- `DATABASE_URL` with the production PostgreSQL connection string.
- `JWT_SECRET` with a securely generated value kept out of version control.
- `CORS_ORIGIN` configured to allow the intended SPA origin.
- `TRUST_PROXY` appropriate to the hosting provider's reverse-proxy setup.
- `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, and `REQUEST_TIMEOUT_MS` based on the deployed environment's security requirements.
- `JWT_ACCESS_TTL_SECONDS`, `JWT_REFRESH_TTL_SECONDS`, and `JWT_SALT_ROUNDS` as required by the authentication configuration.
- `PORT` and `LOG_LEVEL` appropriate to the hosting environment.

Do not assume that variables without a default in `config/default.json` are optional. Check the application's configuration validation and runtime requirements before deploying.

## Docker (Local Production Test)

1. Start the local database:

```bash
npm run db:up
```

2. Build the Docker image:

```bash
docker build -t api-leetcode:latest .
```

3. Run the API container against the local database (on Windows/Mac Docker Desktop, use `host.docker.internal` instead of `localhost` in `DATABASE_URL`):

```bash
docker run --rm -p 3000:3000 --env-file .env api-leetcode:latest
```

Configure the hosting provider to run this command when starting the service.

The hosting environment must provide the configured HTTP port and database connectivity.

### 6. Deployment Verification

After deployment, verify the application's health endpoints:

```text
GET /health
GET /health/live
GET /health/ready
```

Confirm that the API responds correctly and that database-dependent functionality works as expected.

Swagger UI is not exposed at `/docs` when the application configuration uses the `production` environment.

### Security Considerations

- Use HTTPS for public API traffic.
- Store secrets in the hosting provider's secure environment configuration.
- Restrict PostgreSQL access to trusted services.
- Keep dependencies updated and review reported security vulnerabilities.
- Review authentication and authorization before exposing the API publicly.

**Important:** The current test-session endpoints use an `x-user-id` header that does not cryptographically authenticate users. These endpoints must be protected with proper authentication and authorization before public production use.

### Deployment Status

These instructions describe the deployment procedure supported by the repository scripts and Prisma configuration. A complete production deployment has not been verified as part of API-039.

## License

ISC, as declared in `package.json`.

## Problems module (API-029)

`/api/problems` follows the ADR-003 contract: success `{ data, meta? }`, errors `{ code, message, details? }`, lowercase `difficulty` (`easy | medium | hard`; queries and bodies accept any case).

| Route | Auth | Notes |
| :-- | :-- | :-- |
| `GET /api/problems` | optional | `search`, `difficulty`, `tag`, `status`, `page`, `pageSize` (1–100). Ordered by `number`. |
| `GET /api/problems/tags` | public | Tags of visible problems, sorted. |
| `GET /api/problems/stats` | optional | `total` + `byDifficulty` for everyone; `solved`, `attempted`, `unsolved` when logged in. |
| `GET /api/problems/:id` · `/slug/:slug` | optional | Detail with `examples` and `starterCodes`. |
| `POST` · `PATCH /:id` · `DELETE /:id` | required | Create (409 `PROBLEM_SLUG_TAKEN`), update, soft delete. Roles come with API-026. |

- **Optional auth:** without `Authorization` the request is anonymous. If a token is sent it must be valid (401 otherwise), so the BFF can refresh instead of silently showing the anonymous view.
- **Status** (`solved`, `attempted`, `unsolved`) comes from `problem_submissions` of the logged-in user. Anonymous users have nothing solved or attempted.
- **Visible problems** are active (not soft-deleted) and published. Drafts (`isPublished: false`) and deleted problems answer `404 PROBLEM_NOT_FOUND`.
- **Never sent to the client (API-016):** `expectedOutput`, hidden test cases, test cases that are not examples, `outputTolerance`, `ignoreOrder`. Response DTOs are white lists.
- **Judge data (X-004):** `functionName`, test case `input` as a JSON list of arguments, `expectedOutput` as JSON, optional `outputTolerance` and `ignoreOrder`.
- **Migration** `20261203120000_problems_module` keeps existing rows: problems get a `number` by creation date, `problems.tags` (TEXT[]) moves to `tags` + `problem_tags`, test case input/output become JSON strings, and non-example test cases become hidden.
- Example data for problems belongs to the seed (API-027).

## Architecture

See the [architecture overview](https://github.com/Ditmar/leetcode-spa/blob/next/docs/architecture.md) for how the SPA, the API and the CD repository fit together, the folder rules, and where to put new code.

## Piston startup and timing

`PISTON_REQUIRED` defaults to `false`, so the API can start while Piston is not installed. Set it to `true` to validate Piston runtimes before accepting requests and exit non-zero when validation fails. Environment values `true` and `false` are parsed explicitly.

`wallTimeMs` is measured with `performance.now()` for the successful Piston attempt only, including response reading and excluding failed attempts and retry backoff. See [docs/code-runner.md](./docs/code-runner.md) and [docs/piston-integration.md](./docs/piston-integration.md).
