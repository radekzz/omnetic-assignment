# Zentask architecture

This document describes every part of Zentask and how the parts connect: the overview graph, the repository layout, the frontend, the API and its endpoints, the database, one request end to end, the supporting tooling, and the tradeoffs.

Zentask is a React 19 + Chakra UI client backed by a Symfony 7.4 JSON API and PostgreSQL 17. The API contract in [openapi.yaml](openapi.yaml) connects them: the frontend client is generated from it, the backend serves it to Swagger UI, and contract tests check real responses against it.

## At a glance

```mermaid
flowchart LR
  subgraph Browser["Browser: React 19 SPA (src/)"]
    UI["Screens and components<br/>src/auth, src/tasks, src/routes"]
    Hooks["Generated RTK Query hooks<br/>src/api/generated"]
    Cache["RTK Query cache + tags<br/>src/api/zentaskApi.ts"]
    Base["Base query: CSRF token, retry, 401 handling<br/>src/api/baseApi.ts"]
    UI --> Hooks --> Cache --> Base
  end

  Base -- "fetch /api/*<br/>cookie zentask_session<br/>header X-CSRF-Token" --> Proxy["Vite dev server :5173<br/>proxies /api"]
  Proxy --> Kernel

  subgraph API["Symfony 7.4 API on PHP 8.4 :8080 (backend/)"]
    Kernel["Kernel event subscribers<br/>CsrfSubscriber, SecurityHeaders,<br/>ApiExceptionSubscriber"]
    Ctrl["Controllers<br/>Auth, Todo, Docs"]
    Dto["DTOs: validation"]
    Svc["Services: rules, transactions<br/>AccountService, TodoService"]
    Repo["Repositories: SQL via PDO<br/>UserRepository, TodoRepository"]
    Sec["Security: SessionAuth,<br/>AuthenticatedUserResolver, AuthThrottle"]
    Kernel --> Ctrl --> Dto
    Ctrl --> Svc --> Repo
    Ctrl -.-> Sec
  end

  Repo -- "parametrized SQL,<br/>one transaction per create" --> DB[("PostgreSQL 17<br/>users, todos")]

  Spec["openapi.yaml<br/>single API contract"]
  Spec -. "npm run api:generate" .-> Hooks
  Spec -. "served at /api/openapi.yaml,<br/>Swagger UI at /api/docs" .-> Ctrl
  Spec -. "contract tests validate<br/>real responses" .-> Tests["e2e/contract"]
```

Solid arrows are runtime calls. Dotted arrows are build-time or test-time links to the contract.

## Repository layout

```text
.
├── src/                      React frontend
│   ├── index.tsx, App.tsx    Entry point (Redux, Chakra, router providers) and the app shell
│   ├── routes/               Route table, RequireAuth/PublicOnly guards, NotFound, safe redirects
│   ├── api/                  RTK Query: baseApi.ts (CSRF, errors), zentaskApi.ts (cache rules),
│   │   └── generated/        client generated from openapi.yaml (never edited by hand)
│   ├── app/                  Typed Redux store and hooks
│   ├── auth/                 Sign-in/registration form and the session hook
│   ├── components/ui/        In-house building blocks: Button, Card, Checkbox (with their Jest test)
│   ├── tasks/
│   │   ├── screens/          TaskScreen (/todos layout), TaskList, NewTask, TaskDetail (detail + edit)
│   │   └── components/       TaskRow, TaskForm, TaskCompletionButton, TaskDeleteButton
│   ├── theme/                Design tokens and shared style props from the prototype
│   ├── utils/                formatDate (with its Jest test)
│   ├── assets/               Logo, icons, empty-state illustration
│   └── test/                 Jest helpers: fake HTTP backend, renderApp, user actions
├── backend/                  Symfony API
│   ├── public/index.php      Front controller
│   ├── src/
│   │   ├── Kernel.php, Database.php   Micro-kernel and the PDO factory (one connection per request)
│   │   ├── Controller/       AuthController, TodoController, DocsController (Swagger UI)
│   │   ├── Dto/              Request validation (Create/UpdateTodoRequest, Login/RegisterRequest)
│   │   ├── Service/          AccountService, TodoService (key allocation), TodoKeyFormat
│   │   ├── Repository/       UserRepository, TodoRepository: all SQL
│   │   ├── Model/            Todo value object
│   │   ├── Security/         CSRF, session sign-in/out, current-user resolver, rate limiting
│   │   └── Http/             Error type, JSON body parsing, error rendering, security headers
│   ├── migrations/           001 users, 002 todos, 003 case-insensitive usernames
│   ├── migrate.php           Applies migrations when the container starts
│   ├── config/               Services, routes, framework (session cookie) settings
│   ├── resources/docs/       Swagger UI page and its CSRF-aware init script
│   └── tests/                PHPUnit: Unit, Service (concurrency), Functional (HTTP)
├── openapi.yaml              The API contract (OpenAPI 3.1)
├── e2e/                      Playwright: journeys, isolation, contract/, visual/, prototype parity
├── prototype/index.html      The original design the UI must match
├── specs/                    Requirement specs and the assignment traceability matrix
├── docs/                     ADRs, AI workflow, eval records, optional MCP configs
├── scripts/                  API codegen and staleness check, visual tests in Docker, agent loop
├── tools/score-ai-eval.mjs   Validates graded eval reports
├── compose.yaml              PostgreSQL, API, and the api-test profile for PHPUnit
├── .github/workflows/ci.yml  CI: frontend, backend, e2e and visual jobs
└── AGENTS.md, CLAUDE.md, .agents/, .claude/, .codex/   Agent rules, role profiles and skills
```

## Request path

```text
Browser → Vite (:5173) → /api proxy → Symfony on PHP (:8080) → PostgreSQL (Compose network only)
```

Vite forwards relative `/api` requests to the API published on loopback by Compose. The browser sees one origin, so it sends the session cookie with ordinary same-origin requests and no CORS configuration exists. Compose does not publish the database port.

## Frontend

| Path                                                 | Responsibility                                                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [src/index.tsx](src/index.tsx)                       | Mounts the Redux `Provider`, Chakra provider and `RouterProvider`.                                                     |
| [src/routes/routes.tsx](src/routes/routes.tsx)       | The route table, shared by the browser router and Jest's memory router.                                                |
| [src/routes/guards.tsx](src/routes/guards.tsx)       | `RequireAuth` and `PublicOnly`. Both render a status line while the session query is pending.                          |
| [src/routes/navigation.ts](src/routes/navigation.ts) | Same-origin validation of the post-login `from` path and back navigation from forms without duplicate history entries. |
| [src/api/baseApi.ts](src/api/baseApi.ts)             | The single `createApi` instance and its base query (CSRF, session-expiry handling).                                    |
| [src/api/generated/](src/api/generated/)             | Generated endpoints, hooks and types. Do not edit.                                                                     |
| [src/api/zentaskApi.ts](src/api/zentaskApi.ts)       | Cache tags, the optimistic completion toggle, the cache reset on identity change, and the hooks the app imports.       |
| [src/api/errors.ts](src/api/errors.ts)               | Turns API errors into user-facing text and per-field messages.                                                         |
| [src/app/](src/app/)                                 | Typed store (`makeStore`) and hooks.                                                                                   |
| [src/auth/](src/auth/), [src/tasks/](src/tasks/)     | Screens and components. Local UI state (busy flags, form errors, password visibility) stays in components.             |
| [src/components/ui/](src/components/ui/)             | `Button` (`primary`/`secondary`/`back`), `Card` and `Checkbox`: typed wrappers over Chakra primitives.                 |
| [src/theme/](src/theme/)                             | Design tokens from the prototype and shared Chakra style props.                                                        |

### Routes

| Path                            | Screen                                      | Guard         |
| ------------------------------- | ------------------------------------------- | ------------- |
| `/`                             | Redirect to `/todos`                        |               |
| `/login`, `/register`           | Sign-in and registration form               | `PublicOnly`  |
| `/todos`                        | Task list with completion checkbox and menu | `RequireAuth` |
| `/todos/new`                    | New task form                               | `RequireAuth` |
| `/todos/:id`, `/todos/:id/edit` | Task detail and editor                      | `RequireAuth` |
| `*`                             | Not Found page                              |               |

An anonymous visit to a protected URL redirects to `/login` with the original path in router state. After sign-in the user returns there if the path is on the same origin. A signed-in visit to `/login` redirects to `/todos`. Deep links and reloads work because Vite serves `index.html` for unknown paths and the guards wait for `GET /api/auth/me`.

### Server state

All server data lives in the RTK Query cache. Components read it through generated hooks, so identical requests are de-duplicated and each screen gets `isLoading`, `isError` and `data` without its own effects.

- **Tags.** `listTodos` provides `Todo/LIST` and `Todo/<id>` per item, `getTodo` provides `Todo/<id>`, `getCurrentUser` provides `Session`. `createTodo` invalidates the list. `deleteTodo` invalidates the list and the task.
- **Optimistic toggle.** A request that only changes `completed` patches the list and the detail cache immediately. On success the server's version is written into settled caches. On failure the previous value is restored by task id and both tags are invalidated, so the screen re-syncs with the server. Title and description edits wait for the server.
- **Identity change.** Successful login, registration and logout dispatch `resetApiState()`. Mounted hooks re-subscribe for the new session, and late responses of the previous user are dropped because their request IDs no longer match.

## Authentication and CSRF

1. `GET /api/auth/me` answers `200` with `{id, username}` or `401`. The guards derive `loading`, `anonymous`, `authenticated` or `error` from it.
2. A mutation needs `X-CSRF-Token`. The base query fetches the token once from `GET /api/auth/csrf` (which also starts an anonymous session), keeps it in module memory, and shares one in-flight request between concurrent mutations. Nothing is stored in Web Storage.
3. Login and registration migrate the session ID and discard the token on the server. The client drops its cached token after login, registration and logout.
4. A `403` with code `csrf_invalid` drops the token, fetches a new one and retries the request exactly once. The server rejects such requests before doing anything, so the retry cannot apply a change twice.
5. A `401` from a task endpoint means the session expired. The base query invalidates the `Session` tag, the current-user query refetches, and the guard redirects to `/login`. A `401` from login means wrong credentials and is shown on the form. There is no global redirect.

On the server, [CsrfSubscriber](backend/src/Security/CsrfSubscriber.php) compares the header with the session token using `hash_equals` for every `POST`, `PUT`, `PATCH` and `DELETE` under `/api`, before any controller runs. [AuthenticatedUserResolver](backend/src/Security/AuthenticatedUserResolver.php) injects the signed-in user into controller actions and answers `401` otherwise. The session cookie `zentask_session` is `HttpOnly`, `SameSite=Lax`, and `Secure` on HTTPS. [AuthThrottle](backend/src/Security/AuthThrottle.php) limits sign-in per username and IP and sign-in plus registration per IP (`429` with `Retry-After`). See [ADR 0005](docs/adr/0005-backend-layers-and-security.md).

## Backend

| Path                                                                           | Responsibility                                                                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| [backend/src/Controller/](backend/src/Controller/)                             | Map requests to DTOs and services, and results to JSON. `DocsController` serves Swagger UI and the spec.      |
| [backend/src/Dto/](backend/src/Dto/)                                           | Validate bodies with the same rules as `openapi.yaml`. Lengths count Unicode characters.                      |
| [backend/src/Service/](backend/src/Service/)                                   | Registration, authentication, task CRUD, key allocation and its transaction.                                  |
| [backend/src/Repository/](backend/src/Repository/)                             | All SQL. Parametrized PDO statements. Every task query includes `user_id = ?`.                                |
| [backend/src/Security/](backend/src/Security/)                                 | CSRF, authenticated-user resolution, session sign-in/out, rate limiting.                                      |
| [backend/src/Http/](backend/src/Http/)                                         | `ApiException`, JSON body decoding, rendering of every `/api` error as `{code, message, errors?}`, `nosniff`. |
| [backend/migrations/](backend/migrations/), [migrate.php](backend/migrate.php) | Ordered SQL migrations, applied in one transaction when the container starts.                                 |

Errors share one shape. `code` is one of the values of `ErrorCode` in the spec, and validation failures (`422`) add an `errors` map per field. Unexpected exceptions are logged and returned as `500 internal_error` without details.

### API endpoints

| Method and path                                            | Controller action | Auth           | What it does                                               |
| ---------------------------------------------------------- | ----------------- | -------------- | ---------------------------------------------------------- |
| `GET /api/auth/csrf`                                       | `AuthController`  | none           | Starts a session if needed and returns its CSRF token      |
| `GET /api/auth/me`                                         | `AuthController`  | session        | Returns the signed-in user or `401`                        |
| `POST /api/auth/register`                                  | `AuthController`  | CSRF           | Creates an account and signs it in (rate limited per IP)   |
| `POST /api/auth/login`                                     | `AuthController`  | CSRF           | Signs in (rate limited per username + IP and per IP)       |
| `POST /api/auth/logout`                                    | `AuthController`  | CSRF           | Invalidates the session                                    |
| `GET /api/todos`                                           | `TodoController`  | session        | Lists the user's tasks in key order                        |
| `POST /api/todos`                                          | `TodoController`  | session + CSRF | Creates a task and allocates its key                       |
| `GET /api/todos/{id}`                                      | `TodoController`  | session        | Returns one task, `404` if it is missing or someone else's |
| `PATCH /api/todos/{id}`                                    | `TodoController`  | session + CSRF | Changes title, description and/or completion               |
| `DELETE /api/todos/{id}`                                   | `TodoController`  | session + CSRF | Deletes a task; its key is not reused                      |
| `GET /api/openapi.yaml`, `/api/docs`, `/api/docs/assets/*` | `DocsController`  | none           | Serves the contract and Swagger UI                         |

### Database schema

```mermaid
erDiagram
  users ||--o{ todos : owns
  users {
    uuid id PK "generated by the INSERT in UserRepository"
    varchar username "max 40 chars, unique, case-insensitive (migration 003)"
    text password_hash
    bigint last_todo_number "per-user key counter, default 0, CHECK >= 0, never decreases"
  }
  todos {
    uuid id PK "gen_random_uuid()"
    uuid user_id FK "ON DELETE CASCADE"
    text todo_key "e.g. ZEN00001, unique per user"
    bigint number "unique per user"
    varchar title "max 200 chars"
    text description
    boolean completed
  }
```

There are no sequences, triggers or auto-increment columns for keys: the counter in `users.last_todo_number` is the only source of task numbers.

### One request end to end: creating a task

```mermaid
sequenceDiagram
  participant UI as NewTask screen
  participant RTK as RTK Query (baseApi)
  participant API as Symfony API
  participant DB as PostgreSQL

  UI->>RTK: createTodo({title, description})
  alt no CSRF token in memory yet
    RTK->>API: GET /api/auth/csrf
    API-->>RTK: {token}
  end
  RTK->>API: POST /api/todos + cookie + X-CSRF-Token
  Note over API: CsrfSubscriber checks the token<br/>AuthenticatedUserResolver loads the user<br/>CreateTodoRequest validates the body
  API->>DB: BEGIN
  API->>DB: SELECT last_todo_number FROM users WHERE id = ? FOR UPDATE
  API->>DB: UPDATE users SET last_todo_number = n
  API->>DB: INSERT INTO todos (user_id, todo_key, number, ...)
  API->>DB: COMMIT (ROLLBACK on any error)
  API-->>RTK: 201 {id, key: "ZEN0000n", ...}
  RTK->>RTK: invalidate Todo/LIST, list refetches
  RTK-->>UI: success, navigate back to the list
```

### Tasks and transactions

The `users` table stores the identity, password hash and per-user `last_todo_number`. The `todos` table stores a UUID, owner, key, number, title, description and completion state, with unique `(user_id, number)` and `(user_id, todo_key)` constraints.

Creating a task releases the PHP session lock, then runs one transaction in [TodoService](backend/src/Service/TodoService.php):

1. `SELECT last_todo_number FROM users WHERE id = ? FOR UPDATE` locks the owner's row, so concurrent creations by the same user wait here and different users do not block each other.
2. If the next number no longer fits the configured digits, roll back and answer `409 key_range_exhausted`.
3. Update the counter, insert the task with the formatted key, and commit.
4. Any exception rolls the transaction back, including the counter update.

Deleting a task leaves the counter unchanged, so keys are never reused. A foreign, missing or malformed task ID returns `404`, so the API never reveals whether another user's task exists. See [ADR 0001](docs/adr/0001-task-persistence-and-keys.md).

## Supporting parts

| Part                                                                                                                                     | How it works                                                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [scripts/generate-api.mjs](scripts/generate-api.mjs)                                                                                     | Runs `@rtk-query/codegen-openapi` with [openapi-config.cjs](openapi-config.cjs), adds an "auto-generated" banner and formats the output. Same input, same bytes.                                                                                                    |
| [scripts/check-generated.mjs](scripts/check-generated.mjs)                                                                               | Regenerates the client and fails if Git sees a difference (`npm run api:check`, run in CI).                                                                                                                                                                         |
| [compose.yaml](compose.yaml)                                                                                                             | `db` (PostgreSQL with a healthcheck), `api` (built from [backend/Dockerfile](backend/Dockerfile), runs migrations then the PHP server on loopback :8080), `api-test` profile for PHPUnit on `zentask_test`.                                                         |
| [e2e/](e2e/)                                                                                                                             | Playwright. `contract/` validates real HTTP responses against `openapi.yaml` with Ajv. The journey, task and registration specs drive the browser. `visual/` compares screenshots. `prototype-parity.spec.ts` compares computed styles with `prototype/index.html`. |
| [scripts/test-visual.mjs](scripts/test-visual.mjs)                                                                                       | Node script (no shell needed) that runs the visual project inside the pinned Playwright Docker image, so screenshots match the Linux baselines on macOS, Windows and Linux.                                                                                         |
| [src/test/](src/test/)                                                                                                                   | Jest support. `fakeBackend.ts` replaces `fetch` with an in-memory API that enforces sessions and CSRF like the real one, so tests exercise the real store, router and base query.                                                                                   |
| [.github/workflows/ci.yml](.github/workflows/ci.yml)                                                                                     | Four jobs: frontend (API lint, codegen check, lint, format, types, Jest, build, static API docs), backend (PHPStan, PHPUnit on PostgreSQL), e2e (Compose stack, contract and browser tests), visual (Docker screenshots).                                           |
| [specs/](specs/)                                                                                                                         | Requirement IDs with acceptance criteria and links to code and tests; [traceability.md](specs/traceability.md) maps the assignment to them.                                                                                                                         |
| [AGENTS.md](AGENTS.md), [.agents/](.agents/), [.claude/](.claude/), [.codex/](.codex/), [scripts/agent-loop.mjs](scripts/agent-loop.mjs) | Rules, role profiles and skills for coding agents, and the worker → checks → reviewer loop. See [docs/ai-workflow.md](docs/ai-workflow.md).                                                                                                                         |

## Testing

| Layer                | Tool                                            | What it proves                                                                                                                                                                        |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend units/flows | Jest + React Testing Library                    | Routing and guards, session restoration, loading/error states, cache invalidation, optimistic rollback, CSRF retry, cache reset on logout. A fake HTTP backend replaces only `fetch`. |
| Backend              | PHPUnit on real PostgreSQL (`zentask_test`)     | Auth, CSRF, rate limits, Unicode validation, CRUD, isolation and IDOR attempts, key sequence, rollback, key exhaustion, and lock contention observed in `pg_stat_activity`.           |
| Static               | PHPStan level max, ESLint, Prettier, TypeScript |                                                                                                                                                                                       |
| Contract             | Playwright requests + Ajv                       | Real responses (status, headers, body, `code`) match `openapi.yaml`. Every operation must be exercised.                                                                               |
| Browser              | Playwright, desktop and mobile                  | The full journey, deep links and reloads, history, account isolation, and parity with the prototype's styles.                                                                         |
| Visual               | Playwright screenshots in Docker                | Pixel comparisons of every screen against the committed Linux baselines.                                                                                                              |

## Configuration and operational limits

Compose passes `TODO_KEY_PREFIX`, `TODO_KEY_DIGITS`, the rate limits and `TRUSTED_PROXIES` to the API (see the [README](README.md#configuration)). The API runs on the PHP built-in server with four workers, sessions are stored on the container filesystem, and the rate limiter keeps its state in the Symfony filesystem cache. This is a single-instance development setup. A hosted deployment needs TLS, a production web server, shared session and limiter storage, secret management, and `TRUSTED_PROXIES` set to its reverse proxy.

## Tradeoffs

- **PDO instead of Doctrine ORM.** Two tables and one hand-written locking transaction do not justify an ORM. The repositories keep SQL reviewable.
- **Custom session security instead of Symfony Security.** It keeps the contract's error format, CSRF before authentication, and timing equalisation with less configuration. See ADR 0005.
- **Contract-first YAML instead of generated docs.** The spec is reviewed as code, and drift is caught by `api:check` and the contract tests. See [ADR 0004](docs/adr/0004-openapi-contract-and-codegen.md).
- **RTK Query and React Router.** One cache with tags and a generated client replaced hand-written effects. URL-driven screens replaced pathname parsing. See [ADR 0003](docs/adr/0003-frontend-state-and-routing.md).
- **Optimistic updates only for the completion toggle.** That is the fast, frequent action. Edits show server-validated data only.
- **Per-username throttling can lock a user out** when everyone shares one IP. This risk is accepted and documented in ADR 0005.
- **Pixel baselines only in Docker.** They are rendered on Linux, so local runs need Docker (`npm run test:visual`). The cross-platform parity test, which compares computed styles with the prototype, still runs everywhere without Docker.
