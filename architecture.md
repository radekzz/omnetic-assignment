# Zentask architecture

Zentask is a React 19 + Chakra UI client backed by a Symfony 7.4 JSON API and PostgreSQL 17. The API contract in [openapi.yaml](openapi.yaml) connects them: the frontend client is generated from it, the backend serves it to Swagger UI, and contract tests check real responses against it.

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

### Tasks and transactions

The `users` table stores the identity, password hash and per-user `last_todo_number`. The `todos` table stores a UUID, owner, key, number, title, description and completion state, with unique `(user_id, number)` and `(user_id, todo_key)` constraints.

Creating a task releases the PHP session lock, then runs one transaction in [TodoService](backend/src/Service/TodoService.php):

1. `SELECT last_todo_number FROM users WHERE id = ? FOR UPDATE` locks the owner's row, so concurrent creations by the same user wait here and different users do not block each other.
2. If the next number no longer fits the configured digits, roll back and answer `409 key_range_exhausted`.
3. Update the counter, insert the task with the formatted key, and commit.
4. Any exception rolls the transaction back, including the counter update.

Deleting a task leaves the counter unchanged, so keys are never reused. A foreign, missing or malformed task ID returns `404`, so the API never reveals whether another user's task exists. See [ADR 0001](docs/adr/0001-task-persistence-and-keys.md).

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
