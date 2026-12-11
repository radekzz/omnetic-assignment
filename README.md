# Zentask

[![CI](https://github.com/radekzz/omnetic-assignment/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/radekzz/omnetic-assignment/actions/workflows/ci.yml)

Zentask is a personal task manager: a React frontend and a Symfony JSON API on PostgreSQL. Users register, sign in with a cookie session, and manage their own tasks. Every task gets a per-user sequential key such as `ZEN00001` that is never reused.

**Quick links:** [architecture.md (full description)](architecture.md) · [Prerequisites](#prerequisites) · [Run it](#run-it) · [Commands](#commands) · [API docs](#api-documentation) · [Architecture](#architecture) · [Key decisions](#key-decisions) · [Specs](specs/) · [AI workflow evidence](#agentic-engineering)

## Features

- **Accounts.** Register, sign in and sign out. The session lives in an `HttpOnly` cookie and nothing is stored in `localStorage`. Every state-changing request carries a CSRF token. Sign-in and registration attempts are rate limited (`429` with `Retry-After`).
- **Tasks.** Create, list, open, edit, complete or reopen, and delete. The list is split into to-do and completed sections, with a quick actions menu on each row. Deleting asks for confirmation.
- **Sequential keys.** `ZEN00001`, `ZEN00002`, … per user, allocated in one database transaction. Keys stay unique under concurrent requests and are never reused after a delete.
- **Isolation.** A user can only see or touch their own tasks. Someone else's task looks exactly like a missing one (`404`).
- **Routing.** Deep links work (`/todos/:id`, `/todos/:id/edit`). Guards redirect to `/login` and back to the original page after sign-in. Unknown URLs show a not-found page.
- **Responsive cache.** Completing a task is optimistic and rolls back on failure. The RTK Query cache is cleared whenever the signed-in user changes.
- **Prototype look.** The UI matches [prototype/index.html](prototype/index.html), checked by computed-style tests and pixel baselines.

## Prerequisites

| Tool                          | Version                      | Used for                                                                  |
| ----------------------------- | ---------------------------- | ------------------------------------------------------------------------- |
| Docker with Docker Compose v2 | recent Docker Desktop/Engine | API (PHP 8.4, Symfony 7.4) and PostgreSQL 17, backend tests, visual tests |
| Node.js and npm               | Node 22.13 or newer          | Frontend dev server, Jest, Playwright, API tooling                        |
| Free local ports              | `5173`, `8080`               | Vite dev server and API (the API binds to `127.0.0.1` only)               |
| Chromium for Playwright       | optional                     | E2E and contract tests: `npx playwright install chromium`                 |

You do not need PHP, Composer or PostgreSQL on the host. Everything backend-related runs in containers.

## Run it

Works the same on macOS, Windows and Linux. From the project root:

```sh
# Terminal 1: API on 127.0.0.1:8080 + PostgreSQL. The first run builds the image; migrations run on start.
docker compose up

# Terminal 2: frontend on http://localhost:5173 (Vite forwards /api to :8080)
npm install
npm start
```

Docker must be running first. If it is not, `npm run docker:compose` starts Docker Desktop (macOS, Windows), waits until it is ready, and then runs `docker compose up`.

Open http://localhost:5173 and register an account. The API is ready when Terminal 1 logs `PHP ... Development Server (http://0.0.0.0:8080) started`.

Then check the project the way the assignment asks:

```sh
npm test
npm run lint && npm run format:check && npm run typecheck
```

Variants: `docker compose up -d --wait` starts the stack in the background and returns once it is healthy (what CI and the Playwright suites use). `npm ci` installs exactly what `package-lock.json` pins, without updating it.

Measured on a fresh clone (2026-12-11, Apple Silicon, base Docker images already pulled): installing with `npm ci` took 7 s with an empty npm cache, building the API image without cache took 40 s, and starting the stack on an empty database took 5 s.

Stop everything with `docker compose down`. Add `-v` to also delete the database.

**Windows:** use Docker Desktop with the WSL 2 backend and run the commands in PowerShell or any terminal. `.gitattributes` makes Git check out every text file with LF line endings, so `format:check` and the containers behave as on macOS. All npm scripts are Node-based and need no POSIX shell.

## Commands

| Command                                                                      | What it does                                                                                        |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `npm start`                                                                  | Vite dev server on :5173                                                                            |
| `npm run docker:start` · `npm run docker:compose`                            | Start Docker Desktop if it is not running (macOS, Windows) · the same, then `docker compose up`     |
| `npm run build`                                                              | Type check and production build                                                                     |
| `npm test`                                                                   | Jest + React Testing Library: routing, cache, CSRF, optimistic updates, forms                       |
| `npm run lint` · `npm run format:check` · `npm run typecheck`                | ESLint, Prettier, TypeScript                                                                        |
| `npm run api:lint`                                                           | Redocly lint of `openapi.yaml`                                                                      |
| `npm run api:generate`                                                       | Regenerate the RTK Query client in `src/api/generated/` from `openapi.yaml`                         |
| `npm run api:check`                                                          | Regenerate and fail if the committed client is stale                                                |
| `npm run api:docs`                                                           | Build static Redoc docs into `docs/api/index.html` (not committed)                                  |
| `npm run api:contract:test`                                                  | Send real HTTP requests to the running API and validate every response against `openapi.yaml`       |
| `npm run test:e2e`                                                           | Playwright browser journeys on desktop and mobile (Pixel 7), plus prototype parity                  |
| `npm run test:visual`                                                        | Pixel comparison of 9 screens × 2 viewports inside the pinned Playwright Docker image               |
| `npm run test:visual:update`                                                 | Re-record the pixel baselines (look at every changed image before committing it)                    |
| `docker compose --profile test run --rm api-test vendor/bin/phpunit`         | Backend unit and functional tests on a real PostgreSQL database (`zentask_test`), incl. concurrency |
| `docker compose --profile test run --rm api-test vendor/bin/phpstan analyse` | PHPStan at level max                                                                                |
| `npm run agent:loop -- --task <file>`                                        | Worker → checks → independent reviewer loop, see [docs/ai-workflow.md](docs/ai-workflow.md)         |

Playwright tests need the Compose stack running. They start Vite themselves and create uniquely named accounts, so they can run against a database that already has data. [testing.md](testing.md) explains what each suite proves.

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on pushes to `master` and on pull requests, in four jobs: frontend, backend, e2e and visual. It runs every check above except `test:visual:update` and the agent loop. The visual job fails if baselines are missing; new baselines are recorded only through a manual run with `update_visual_baselines`.

### Configuration

Set these in the shell before `docker compose up`:

| Variable                             | Default                   | Effect                                                                                       |
| ------------------------------------ | ------------------------- | -------------------------------------------------------------------------------------------- |
| `TODO_KEY_PREFIX`, `TODO_KEY_DIGITS` | `ZEN`, `5`                | Format of new task keys (1–10 uppercase letters, 1–18 digits). Existing keys stay unchanged. |
| `LOGIN_RATE_LIMIT`                   | `5`                       | Sign-in attempts per username and client IP per 15 minutes.                                  |
| `AUTH_IP_RATE_LIMIT`                 | `100` (`1000` in Compose) | Sign-in and registration attempts per client IP per 15 minutes.                              |
| `TRUSTED_PROXIES`                    | empty                     | Reverse proxy addresses whose `X-Forwarded-For` is trusted. Use the proxy's own address.     |

## API documentation

| What                 | Where                                                                               |
| -------------------- | ----------------------------------------------------------------------------------- |
| OpenAPI 3.1 contract | [openapi.yaml](openapi.yaml), also served at http://localhost:8080/api/openapi.yaml |
| Swagger UI           | http://localhost:5173/api/docs or http://localhost:8080/api/docs                    |
| Static docs (Redoc)  | `npm run api:docs`, then open `docs/api/index.html`                                 |

"Try it out" in Swagger UI works for signed-in endpoints: it uses the same-origin session cookie and fetches a CSRF token before each state-changing request. Call `register` or `login` first.

### Changing the API

`openapi.yaml` is the only API description. The client in `src/api/generated/` is generated from it and committed. Never edit generated files.

1. Describe the endpoint in `openapi.yaml`: path, unique `operationId`, tag, named schemas, shared error responses, and `security` (`sessionCookie`, plus `csrfToken` for mutations). Run `npm run api:lint`.
2. Run `npm run api:generate`.
3. Backend: a DTO in `backend/src/Dto/`, an owner-scoped parametrized query in `backend/src/Repository/`, rules and transactions in `backend/src/Service/`, a thin action in `backend/src/Controller/`. CSRF and authentication apply automatically; declare an `AuthenticatedUser $user` argument for signed-in routes.
4. Cache tags or optimistic updates go in [src/api/zentaskApi.ts](src/api/zentaskApi.ts).
5. Add PHPUnit coverage and a scenario in `e2e/contract/api.contract.spec.ts`. The contract suite fails when a documented operation is never exercised.

The [zentask-api-contract](.agents/skills/zentask-api-contract/SKILL.md) skill walks an agent through the same steps. CI fails when the spec does not lint, the generated client is stale, or a real response does not match the spec.

## Architecture

```
Browser ── React 19 + React Router 7 + Chakra UI v3
   │        └─ one RTK Query API (src/api): generated endpoints, cache tags, CSRF-aware base query
   │  /api (Vite proxy in dev)
   ▼
Symfony 7.4 micro-kernel (PHP 8.4)
   ├─ event subscribers: CSRF check, security headers, JSON error rendering
   ├─ Controller → Dto (validation) → Service (rules, transactions) → Repository (PDO, owner-scoped SQL)
   └─ Security: session auth, AuthenticatedUser resolver, rate limiter
   ▼
PostgreSQL 17 (users, todos, per-user key counter; SQL migrations in backend/migrations)
```

| Path                                                       | Responsibility                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/routes/`                                              | Route table, `RequireAuth`/`PublicOnly` guards, safe post-login redirects       |
| `src/api/`                                                 | The single RTK Query API, CSRF-aware base query, cache rules, error helpers     |
| `src/app/`                                                 | Typed Redux store and hooks                                                     |
| `src/auth/`, `src/tasks/`                                  | Screens and components                                                          |
| `src/components/ui/`                                       | In-house `Button`, `Card` and `Checkbox` built on Chakra primitives             |
| `src/theme/`                                               | Design tokens and shared Chakra style props                                     |
| `backend/src/{Controller,Dto,Service,Repository,Security}` | HTTP mapping, input validation, business rules, SQL, session/CSRF/rate limiting |
| `backend/migrations/`                                      | Ordered SQL migrations                                                          |
| `backend/tests/`, `src/**/*.test.ts(x)`, `e2e/`            | PHPUnit, Jest, Playwright                                                       |

**Full description: [architecture.md](architecture.md).** It has a graph of how the frontend, API, backend layers and database connect, the complete directory layout, every API endpoint, the database schema, one request traced end to end, authentication and the CSRF lifecycle, transactions, the supporting tooling, and the tradeoffs.

## Key decisions

| Decision                                                                                                                     | Record                                                    |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Keys come from a per-user counter row locked with `SELECT … FOR UPDATE` in the same transaction as the insert. No sequences. | [ADR 0001](docs/adr/0001-task-persistence-and-keys.md)    |
| Agent roles, independent review and honest evidence                                                                          | [ADR 0002](docs/adr/0002-agent-workflow.md)               |
| RTK Query for all server state, React Router with guards, cache reset on identity change, optimistic completion only         | [ADR 0003](docs/adr/0003-frontend-state-and-routing.md)   |
| `openapi.yaml` is the single contract. The client is generated and committed. Contract tests validate real responses.        | [ADR 0004](docs/adr/0004-openapi-contract-and-codegen.md) |
| Layered backend on plain PDO, central CSRF and auth, rate limiting with an accepted lockout risk                             | [ADR 0005](docs/adr/0005-backend-layers-and-security.md)  |

## Specs and traceability

[specs/](specs/) holds requirement specs for authentication, task management, task keys, the API contract and security. Each has acceptance criteria, invariants and edge cases, and links to the code and tests. They were written after the implementation, on 2026-12-11, and are the baseline for future changes. [specs/traceability.md](specs/traceability.md) maps every requirement of the original assignment to its implementation, tests and status.

## Agentic engineering

| What                                                                                    | Where                                                                                      |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Rules for agents: conventions, roles, independent review process, Definition of Done    | [AGENTS.md](AGENTS.md) (Claude Code reads it through [CLAUDE.md](CLAUDE.md))               |
| Role profiles: implementer, read-only reviewer, QA                                      | [.claude/agents/](.claude/agents/) (Claude Code), [.codex/agents/](.codex/agents/) (Codex) |
| Skills: implement, verify, security review, API contract, UI parity                     | [.agents/skills/](.agents/skills/), linked into `.claude/skills/`                          |
| Worker → tester → reviewer loop                                                         | [scripts/agent-loop.mjs](scripts/agent-loop.mjs) (`npm run agent:loop`)                    |
| Workflow, audit log of agent runs, orchestration checks with exact commands and results | [docs/ai-workflow.md](docs/ai-workflow.md)                                                 |
| Eval scenarios, rubric and recorded runs                                                | [docs/ai-evals.md](docs/ai-evals.md), [docs/evals/](docs/evals/)                           |
| Optional MCP servers (Playwright, Context7), opt-in only                                | [docs/mcp/](docs/mcp/)                                                                     |

## Known limitations

- Rate limiter state and sessions live on a single API instance. Running several instances would need a shared store.
- Login throttling per username and IP lets someone briefly lock a user out from one IP. ADR 0005 accepts this risk.
- Pixel baselines are rendered on Linux. Run `npm run test:visual` (Docker) instead of comparing on macOS or Windows directly.
