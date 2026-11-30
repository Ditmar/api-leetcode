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

Requirements:

- Node.js >= 22.20.0
- Docker and Docker Compose

```bash
# Install dependencies
npm ci

# Create the local environment configuration
cp .env.example .env

# Start the local PostgreSQL database
npm run db:up

# Generate the Prisma client
npx prisma generate

# Apply existing database migrations
npx prisma migrate deploy

# Start the API
npm run dev
```


On Windows PowerShell, use `Copy-Item .env.example .env` to copy the environment file.

Do not overwrite an existing `.env` file without reviewing its contents.

The server will run at `http://localhost:3000`.

Swagger documentation is available at `http://localhost:3000/api-docs`.

Health checks:

- `GET /health/live`
- `GET /health/ready`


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

## 🤝 Contributing

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is under the ISC License.


## Environment Configuration

The API uses the `config` package and `dotenv` to manage its configuration.

### Configuration files

- `config/default.json`: Base configuration and default values.
- `config/development.json`: Local development configuration.
- `config/test.json`: Test-only configuration.
- `config/custom-environment-variables.json`: Maps environment variables to configuration properties.
- `.env.example`: Local development environment template.

### Application environments

`NODE_ENV` defines the application environment:

- `development`: Human-readable logs and Swagger enabled.
- `test`: Test configuration with fake credentials.
- `production`: JSON logs, strict secret validation and Swagger disabled.

Docker uses `NODE_ENV=production` for both pre-production and production deployments.

### Environment variables

| Variable | Default or local example | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Application environment: development, test or production. |
| `PORT` | `3000` | HTTP server port. |
| `LOG_LEVEL` | `info` | Application logging level. |
| `JWT_SECRET` | Local-only test key | JWT signing secret. Required outside test mode. Production requires a unique secret of at least 32 characters and rejects known insecure values. |
| `JWT_ACCESS_TTL_SECONDS` | `900` | Access token lifetime in seconds (15 minutes). |
| `JWT_REFRESH_TTL_SECONDS` | `604800` | Refresh token lifetime in seconds (7 days). |
| `JWT_SALT_ROUNDS` | `10` | bcrypt password hashing cost factor. |
| `DATABASE_URL` | Local PostgreSQL URL in `.env.example` | Database connection URL. Required in production. |
| `CORS_ORIGIN` | Empty | Comma-separated list of allowed origins. |
| `TRUST_PROXY` | `false` | Trusted proxy configuration. Accepts false, a hop count or trusted IPs/subnets. |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limiting window in milliseconds. |
| `RATE_LIMIT_MAX` | `100` | Global request limit per window and client IP. |
| `AUTH_RATE_LIMIT_MAX` | `10` | Authentication request limit per window and client IP. |
| `REQUEST_TIMEOUT_MS` | `30000` | HTTP request timeout in milliseconds. |

### JWT token expiration

Both token lifetimes are configured in seconds and must be positive integers.

The access token expires after 15 minutes by default to reduce the time during which a compromised token can be used.

The refresh token expires after 7 days by default, preserving the existing session renewal behavior.

The API converts the refresh token lifetime from seconds to milliseconds when calculating its expiration date.

### Production security

The credentials in `.env.example` are intended exclusively for local development.

Never reuse the example signing key or local database credentials in production.

Generate a unique signing secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Do not commit `.env` files or production secrets to the repository.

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
chore: release v0.1.0   # generated automatically by release-it, do not write by hand

## Architecture

See the [architecture overview](https://github.com/Ditmar/leetcode-spa/blob/next/docs/architecture.md) for how the SPA, the API and the CD repository fit together, the folder rules, and where to put new code.
