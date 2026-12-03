# api-leetcode

REST API for a coding practice platform inspired by LeetCode. The application provides authentication, coding problems, courses, contests, tests, and solution submissions.

## Technologies

- Node.js **>= 22.20.0** and TypeScript
- Express 4
- PostgreSQL 13 for the local Docker environment
- Prisma ORM 6
- JWT authentication for protected endpoints using `AuthMiddleware.validateToken`
- Vitest for automated testing
- Swagger UI and OpenAPI 3.0 for API documentation
- ESLint, Prettier, and Husky for code quality

## Requirements

- Node.js **>= 22.20.0** and npm
- Docker with Docker Compose to run the provided local database, or access to an existing PostgreSQL instance

## Local Installation and Setup

### 1. Install dependencies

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
npm run db:up
```

The Docker Compose configuration defines:

- Container: `leetcode-db`
- Database: `leetcode_db`
- Local port: `5432`

An existing PostgreSQL instance can be used instead of Docker.

### 4. Generate the Prisma Client and run migrations

```bash
npx prisma generate
npm run prisma:migrate
```

The `prisma:migrate` script executes:

```bash
npx prisma migrate dev
```

**Important:** This command is intended for development databases. Do not use `prisma migrate dev` directly in production.

### 5. Start the development server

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

For detailed endpoint contracts, refer to `openapi.yaml`.

### Authentication and Current Security Behavior

Endpoints marked with `bearerAuth` in the OpenAPI specification require an access token:

```http
Authorization: Bearer <token>
```

The following authentication endpoints do not require an access JWT:

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/refresh`

The logout endpoint receives a `refreshToken` in its JSON request body and does not currently use JWT authentication middleware on its route.

#### Important Security Limitation: Test Endpoints

The following endpoints currently rely on middleware that reads the `x-user-id` request header:

- `POST /api/tests/{id}/start`
- `GET /api/tests/{id}/questions`
- `POST /api/tests/{id}/submit`

This header-based mechanism **does not cryptographically verify user identity** and must not be considered equivalent to JWT authentication.

**Do not use this header as proof of identity in a public production deployment without first implementing proper authentication and authorization.**

## Available npm Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server using Nodemon. |
| `npm run build` | Compile TypeScript and resolve path aliases with `tsc-alias`. |
| `npm start` | Run the compiled application from `dist/index.js`. |
| `npm run lint` | Run ESLint on `src/**/*.ts`. |
| `npm run lint:fix` | Run ESLint with automatic fixes. |
| `npm run format` | Format TypeScript files using Prettier. |
| `npm test` | Run automated tests once using Vitest. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run test:coverage` | Run tests with coverage reporting. |
| `npm run db:up` | Start the local PostgreSQL database using Docker Compose. |
| `npm run prisma:migrate` | Run Prisma development migrations. |

### Build and Run

To build the application:

```bash
npm run build
```

To start the compiled application:

```bash
npm start
```

## Code Quality and Testing

Run the following checks before submitting changes:

```bash
npm run lint

# Linting with automatic fixes
npm run lint:fix

# Format - Applies consistent code formatting
npm run format
```

## 🔧 Available Endpoints

### GET /

Basic test endpoint

```json
{
  "message": "API is working correctly! 🚀",
  "timestamp": "2026-12-03T10:00:00.000Z",
  "endpoints": {
    "health": "/health",
    "healthLive": "/health/live",
    "healthReady": "/health/ready",
    "auth": "/api/auth",
    "tests": "/api/tests",
    "courses": "/api/courses"
  }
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

Tests use Vitest and Supertest for automated unit and HTTP route testing.

### Requirements

- Node.js `>=22.20.0`
- `npm install` (no database or Docker is needed for `npm test`; the integration tests need PostgreSQL, see below)

### Scripts

```bash
# Run all tests once (used by CI)
npm test
npm run build
```

Automated tests are implemented with Vitest. Some tests use mocks or in-memory repositories, while integration tests may require additional services.

### Line Ending Considerations

On Windows, ESLint and Prettier may report errors such as:

```text
Delete ␍
```

These errors indicate a mismatch between CRLF and LF line endings.

Before applying automatic fixes, review the repository's formatting conventions and avoid introducing unrelated changes across existing source files.

For a temporary, non-modifying lint check that accepts the current file line endings, run:

```bash
npx eslint "src/**/*.ts" --rule 'prettier/prettier: ["error", {"endOfLine": "auto"}]'
```

This command does not modify the repository configuration.

**Note:** This temporary check does not replace fixing the underlying line-ending inconsistency. The standard `npm run lint` command should pass before the project considers its default lint configuration fully validated.

### OpenAPI Validation

Validate the OpenAPI specification locally:

```bash
npx --yes @apidevtools/swagger-cli@4.0.4 validate openapi.yaml
```

This command checks the structure and references of `openapi.yaml`.

It does not guarantee that every endpoint contract matches the runtime implementation.

The command is not currently defined as an npm script in `package.json`.

### GitHub Actions Validation

The repository includes an OpenAPI validation workflow:

```text
.github/workflows/openapi.yml
```

The workflow runs when a Pull Request targets `next` or `master` and modifies either:

- `openapi.yaml`
- `.github/workflows/openapi.yml`

It can also be triggered manually through GitHub Actions.

The workflow uses Node.js 22 and validates the OpenAPI specification with `swagger-cli`.

## Repository Structure

```text
api-leetcode/
├── .github/
│   └── workflows/             # GitHub Actions workflows
├── config/                    # Application and environment configuration
├── local-database/            # Local PostgreSQL Docker configuration
├── prisma/                    # Prisma schema and database migrations
├── src/
│   ├── auth/                  # Authentication module
│   ├── problems/              # Coding problems module
│   ├── course/                # Courses module
│   ├── contests/              # Contests module
│   ├── tests/                 # Tests module
│   ├── submissions/           # Solution submissions module
│   ├── share/                 # Shared infrastructure and utilities
│   ├── config/                # Swagger and application configuration
│   ├── app.ts                 # Express app and route registration
│   ├── container.ts           # Dependency injection and controllers
│   └── index.ts               # Application startup entry point
├── test/                      # Automated tests
├── openapi.yaml               # OpenAPI 3.0 specification
├── prisma.config.ts           # Prisma configuration
├── package.json               # Dependencies and npm scripts
└── README.md                  # Project documentation
```

## How to Create a New Module

The project organizes its features into modules under `src/`, separating business logic from application and infrastructure concerns.

To implement a new module, follow the existing repository conventions.

### 1. Create the module directory

Create a directory under `src/` using the module name.

For example:

```text
src/new-module/
```

### 2. Organize the module layers

Use the following structure when appropriate:

```text
src/new-module/
├── domain/
├── application/
└── infrastructure/
```

Responsibilities:

- **`domain/`**: Domain entities, business rules, and repository interfaces.
- **`application/`**: Use cases, application services, and Data Transfer Objects (DTOs).
- **`infrastructure/`**: HTTP controllers, routes, database repositories, and external service adapters.

Adapt the structure to the actual requirements of the module while following existing project conventions.

### 3. Implement the business logic

Define the required domain models and application use cases.

Keep business logic independent from Express controllers and Prisma-specific persistence details whenever possible.

Use repository interfaces or other abstractions to separate application logic from infrastructure implementations.

### 4. Implement HTTP routes

Create the required controllers and routes under the infrastructure layer.

Register the module router in `src/app.ts`.

Create and inject the required controllers through
`src/container.ts`.

Keep `src/index.ts` as the application startup entry point.

Apply the appropriate authentication, authorization, and validation mechanisms to each endpoint.

### 5. Update the OpenAPI specification

Document every new or modified endpoint in:

```text
openapi.yaml
```

Include, as applicable:

- HTTP method and path
- Operation summary and description
- Path and query parameters
- Authentication requirements
- Request body schemas
- Successful responses
- Error responses
- Request and response examples

Validate the specification after making changes.

### 6. Add automated tests

Create tests under:

```text
test/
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

```bash
npx --yes @apidevtools/swagger-cli@4.0.4 validate openapi.yaml
```

If the standard lint command fails because of existing CRLF line-ending inconsistencies, investigate the issue without automatically reformatting unrelated files.

Refer to the existing modules, especially `src/problems/`, for practical examples of the project's architecture and conventions.

### ⚙️ Piston Code Executor & `wallTimeMs`

The API integrates with a self-hosted **Piston** instance via the `CodeRunner` port (`src/domain/code-runner/code-runner.interface.ts`) and `PistonCodeRunner` adapter (`src/infrastructure/code-runner/piston-code-runner.ts`).

- **Configuration Variables**: `PISTON_URL`, `PISTON_TOKEN`, `PISTON_COMPILE_TIMEOUT_MS`, `PISTON_RUN_TIMEOUT_MS`, `PISTON_MEMORY_LIMIT_BYTES`, `PISTON_MAX_OUTPUT_SIZE_BYTES`, `PISTON_MAX_CODE_SIZE_BYTES`, and `PISTON_LANGUAGE_MAP`.
- **Wall Time (`wallTimeMs`)**: Every `RunCodeResult` reports the `performance.now()` duration of the successful Piston attempt, including response reading and excluding failed attempts and retry backoff. See [`docs/code-runner.md`](./docs/code-runner.md) for architecture details and [`docs/piston-integration.md`](./docs/piston-integration.md) for the reproducible local procedure.


## Contribution and Release Workflow

The repository uses the following shared branches:

- **`next`**: Integration branch for approved changes.
- **`master`**: Stable release branch.

### Contributing

1. Create or use a feature branch following the `feature/...` naming convention.
2. Implement the changes associated with the assigned issue.
3. Add or update tests and documentation when necessary.
4. Run the applicable lint, test, build, and OpenAPI validation checks.
5. Update the feature branch against `origin/next` using the rebase procedure agreed upon by the team.
6. Open a Pull Request targeting `next`, following the team's review process.

**Do not push feature changes directly to `next` or `master`.**


### Versioning and Releases

The project uses `release-it` and Conventional Commits to automate versioning, changelog generation, and Git tags.

**Branch flow:**

- `next`: Integration branch for approved pull requests. The release workflow generates release candidates (`x.y.z-rc.N`).
- `master`: Stable release branch. Merging `next` into `master` triggers the stable release workflow.

The version increment is determined by commit messages:

| Commit prefix | Version increment |
| --- | --- |
| `fix:` | Patch |
| `feat:` | Minor |
| `feat!:` or `BREAKING CHANGE` | Major |
| `chore:`, `docs:`, `refactor:` | No direct increment |

**Avoiding duplicate tags and versions**

Both workflows fetch Git tags before running `release-it` and skip release commits to prevent an infinite release loop.

### Docker Image

The image `ditmar/api-leetcode:<version>` is built and pushed by the release workflow after a new version is created.

Docker Hub tags are immutable, so each published image needs a new version.

### Required Secrets

- `RELEASE_TOKEN`: A fine-grained personal access token from a repository administrator, limited to this repository with `Contents: Read and write`. Configure it under GitHub Actions secrets because protected branches require review.
- `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`: Credentials used to publish the Docker image.

### Local Release Commands

The following scripts exist in `package.json`:

```bash
npm run release:rc
npm run release
```

The release workflows normally handle publishing automatically. Manual releases should only be performed by authorized maintainers.

### Commit Convention

Examples of Conventional Commits:

```text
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

Never commit production credentials or secrets to the repository.

### 3. Install Dependencies and Build

From the repository root, install the dependencies required for building the application:

```bash
npm ci
```

Generate the Prisma Client:

```bash
npx prisma generate
```

Build the TypeScript application:

```bash
npm run build
```

The compiled application is generated in the `dist/` directory.

### 4. Apply Database Migrations

Before starting the application, apply existing Prisma migrations to the target database:

```bash
npx prisma migrate deploy
```

This command applies pending migrations without creating new development migrations.

Ensure that the database is accessible and that its credentials are configured correctly.

Use a database backup and review pending migrations before updating an existing production database.

### 5. Start the Application

Start the compiled application:

```bash
npm start
```

The command executes:

```bash
node dist/index.js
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
