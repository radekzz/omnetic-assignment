# Zentask

Zentask is a personal task manager with a React frontend and a Symfony JSON API on PostgreSQL. Users register, sign in with a cookie session, and create, list, open, edit, complete and delete their own tasks. Each task gets a per-user sequential key such as `ZEN00001`. Keys are never reused.

## Run locally

With Docker Compose and Node.js 22.13+ installed, run these from the project root:

```sh
docker compose up --build -d   # API on 127.0.0.1:8080 + PostgreSQL, migrations run on start
npm install
npm start                      # http://localhost:5173, Vite forwards /api to :8080
```

| What             | Where                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------- |
| App              | http://localhost:5173 (routes `/login`, `/register`, `/todos`, `/todos/:id`, ...)     |
| OpenAPI contract | [openapi.yaml](./openapi.yaml), also served at http://localhost:8080/api/openapi.yaml |
| Swagger UI       | http://localhost:5173/api/docs or http://localhost:8080/api/docs                      |
| Static API docs  | `npm run api:docs` writes `docs/api/index.html` (Redoc)                               |

Swagger UI's "Try it out" works for authenticated endpoints: it uses the session cookie of the same origin and fetches a CSRF token for every state-changing request. Call `register` or `login` first.

### Configuration

| Variable                             | Default                   | Effect                                                                                       |
| ------------------------------------ | ------------------------- | -------------------------------------------------------------------------------------------- |
| `TODO_KEY_PREFIX`, `TODO_KEY_DIGITS` | `ZEN`, `5`                | Format of new task keys (1–10 uppercase letters, 1–18 digits). Existing keys stay unchanged. |
| `LOGIN_RATE_LIMIT`                   | `5`                       | Sign-in attempts per username and client IP per 15 minutes.                                  |
| `AUTH_IP_RATE_LIMIT`                 | `100` (`1000` in Compose) | Sign-in and registration attempts per client IP per 15 minutes.                              |
| `TRUSTED_PROXIES`                    | empty                     | Reverse proxy addresses whose `X-Forwarded-For` is trusted. Use the proxy's own address.     |

Set them in the shell before `docker compose up`.

## Tests and checks

```sh
npm test                       # Jest + React Testing Library (routing, cache, CSRF, optimistic updates)
npm run lint && npm run format:check && npm run typecheck
npm run build

npm run api:lint               # Redocly lint of openapi.yaml
npm run api:check              # regenerates the API client and fails if the committed one differs

# Backend (real PostgreSQL in the Compose network, database zentask_test)
docker compose --profile test run --rm api-test vendor/bin/phpunit
docker compose --profile test run --rm api-test vendor/bin/phpstan analyse

# Against the running Compose stack (Playwright starts Vite when needed)
npx playwright install chromium
npm run api:contract:test      # real HTTP responses validated against openapi.yaml
npm run test:e2e               # browser journeys on desktop and mobile viewports
npm run test:visual            # pixel comparisons inside the pinned Playwright Docker image
```

Playwright creates uniquely named accounts. `e2e/prototype-parity.spec.ts` checks the visual match on every run. Pixel baselines for `e2e/visual` are recorded on Linux inside `mcr.microsoft.com/playwright` (font rendering differs between operating systems) and belong in `e2e/visual/__screenshots__`.

**Baselines are not committed yet.** Recording them locally failed: the Docker Desktop disk had too little space for the image. Until they exist, CI skips the visual job with a warning. To bootstrap them on the CI architecture, run the CI workflow manually with `update_visual_baselines` checked, download the `visual-baselines` artifact into `e2e/visual/__screenshots__/`, and commit it. Locally, `npm run test:visual:update` records them for your CPU architecture.

`e2e/prototype-parity.spec.ts` compares computed styles of the app with the original design in [prototype/index.html](./prototype/index.html).

## Change the API

[openapi.yaml](./openapi.yaml) is the only API description. The frontend client in `src/api/generated/` is generated from it and committed. Never edit generated files.

To add or change an endpoint:

1. Describe it in `openapi.yaml`: path, unique `operationId`, tag, named request and response schemas, error responses (`$ref` the shared ones), and `security` (`sessionCookie`, plus `csrfToken` for mutations). Run `npm run api:lint`.
2. Run `npm run api:generate`. It updates the types, endpoints and hooks in `src/api/generated/zentaskApi.ts`.
3. Implement the backend: a DTO in `backend/src/Dto/` for the request body, a repository method with an owner-scoped, parametrized query, a service method for business rules and transactions, and a thin controller action in `backend/src/Controller/`. CSRF and authentication apply automatically: declare an `AuthenticatedUser $user` argument for signed-in routes.
4. If the new endpoint affects caching, add `providesTags`, `invalidatesTags` or an optimistic update in [src/api/zentaskApi.ts](./src/api/zentaskApi.ts) and export its hook there.
5. Add PHPUnit coverage and a contract scenario in `e2e/contract/api.contract.spec.ts`. The contract suite fails when a documented operation is never exercised.

CI fails when the spec does not lint, the generated client is stale, or a real response does not match the spec.

## Where the code lives

| Path                                                       | Responsibility                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/routes/`                                              | Route table, `RequireAuth`/`PublicOnly` guards, safe post-login redirects       |
| `src/api/`                                                 | The single RTK Query API, CSRF-aware base query, cache rules, error helpers     |
| `src/app/`                                                 | Typed Redux store and hooks                                                     |
| `src/auth/`, `src/tasks/`                                  | Screens and components                                                          |
| `src/theme/`                                               | Design tokens and shared Chakra style props                                     |
| `backend/src/{Controller,Dto,Service,Repository,Security}` | HTTP mapping, input validation, business rules, SQL, session/CSRF/rate limiting |
| `backend/migrations/`                                      | Ordered SQL migrations                                                          |
| `backend/tests/`, `src/**/*.test.ts(x)`, `e2e/`            | PHPUnit, Jest, Playwright                                                       |

See [architecture.md](architecture.md) for the request flow, authentication, transactions and tradeoffs, and [docs/adr/](docs/adr/) for the decisions.

## Agentic engineering

The work is split into implementation, independent review and QA roles. See the [workflow and audit log](docs/ai-workflow.md), the [evaluation prompts](docs/ai-evals.md), and [AGENTS.md](AGENTS.md).
