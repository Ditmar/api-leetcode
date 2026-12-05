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

## 🛠️ Available Scripts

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

The server will run at `http://localhost:3000`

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

- Test files end with `.test.ts` and live in the root `test/` folder.
- `vitest.config.mts` sets `NODE_ENV=test`, so `config/test.json` is loaded.
- Use cases are tested with in-memory repositories, so no real database is used.
- Route tests (login, `me`, refresh, logout) will be added after API-021.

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

Every route has at least one success test and one failure test, and access control is checked (another user's session, submission or list → `403`).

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

## 🤝 Contributing

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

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

Docker image

The image `ditmar/api-leetcode:<version>` is built and pushed by the release workflow, after
the new version is created. Docker Hub tags are immutable, so every image needs a new version.

Required secrets

- `RELEASE_TOKEN`: `next` and `master` require a review, so the default `GITHUB_TOKEN` cannot
  push the release commit. Create a fine-grained personal access token of a repository
  administrator, limited to this repository, with `Contents: Read and write`, and save it in
  Settings → Secrets and variables → Actions.
- `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`: used to push the image.

Local commands

bashnpm run release:rc   # manually generate an RC (normally done by the pipeline on next)
npm run release      # manually generate a stable version (normally done by the pipeline on master)

Commit convention

feat(auth): add Google login
fix(api): fix timeout on submissions endpoint
chore: release v0.1.0   # generated automatically by release-it, do not write by hand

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
