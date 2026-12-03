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
- `npm install` (no database or Docker is needed for the current tests)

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

### Deterministic problem fixtures and local code execution

The local database includes three repeatable Python stdin/stdout problems:

| Problem | ID | Visible example | Hidden case |
| --- | --- | --- | --- |
| Sum Two Integers | `00000000-0000-4000-8000-000000000501` | `2 3` → `5` | `-9 4` → `-5` |
| Maximum of Three Integers | `00000000-0000-4000-8000-000000000502` | `3 1 4` → `4` | `-8 -3 -12` → `-3` |
| Palindrome Check | `00000000-0000-4000-8000-000000000503` | `level` → `true` | `copilot` → `false` |

Each detail response includes only the visible test case. The seed can be run
repeatedly; it replaces the fixture test cases and starter code for each seeded
problem. It refuses to run when `NODE_ENV=production` is set.

On a Linux CI runner, start the local PostgreSQL 13 and Python executor image,
then migrate, seed, and run the API on the host:

```bash
npm ci
docker compose -p api-spa-e2e -f local-database/database.yaml up -d --build --wait db executor-python
export NODE_ENV=development
export DATABASE_URL='postgresql://your_username:your_password@localhost:5432/leetcode_db?schema=public'
export JWT_SECRET='spa-e2e-only-secret-at-least-32-chars'
export PORT=3000
npx prisma generate
npx prisma migrate deploy
npm run db:seed:problems
npm run dev
```

Compose starts Postgres 13 and builds the isolated `executor-python:latest`
image with Python 3.12.0. It does not apply migrations or seed data. Keep the
API on the host so it can invoke the Docker CLI; no Piston service or RabbitMQ is
required for this local E2E path. The current problem schema stores stdin and
expected output as text. `GET /api/problems?difficulty=EASY` accepts uppercase
difficulty values.

`POST /api/submissions/run` and `POST /api/submissions` accept
`{ "problemId": "...", "language": "python", "code": "..." }` and respond with
HTTP 202 and `{ "data": { "submissionId": "...", "status": "pending" } }`.
Poll the authenticated `GET /api/submissions/:id` endpoint; its successful
response is wrapped in `{ "data": ... }`. Runs execute visible examples only;
submits execute all cases. Hidden case inputs and outputs are not returned.
The local worker is in-process and does not survive API restarts; it is intended
for local E2E, not as a replacement for the planned durable RabbitMQ worker.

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

## Architecture

See the [architecture overview](https://github.com/Ditmar/leetcode-spa/blob/next/docs/architecture.md) for how the SPA, the API and the CD repository fit together, the folder rules, and where to put new code.
