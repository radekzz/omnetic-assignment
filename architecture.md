# Zentask architecture

Zentask is a React and Chakra UI client backed by a Symfony JSON API and PostgreSQL. The current application supports session authentication, creating, listing, opening, editing and deleting personal tasks, and changing their completion state.

## Request path

```text
Browser → Vite (:5173) → /api proxy → Symfony/PHP (:8080) → PostgreSQL (Compose db)
```

In development, Vite serves the frontend and forwards relative `/api` requests to the loopback API published by Compose. This keeps the browser-facing requests on the frontend origin and lets the browser send the session cookie with ordinary same-origin fetches. PostgreSQL is reachable by the API over the Compose network. Compose does not publish the database port.

## Frontend

| File                                           | Responsibility                                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [src/index.tsx](src/index.tsx)                 | Mounts React and the frontend providers.                                                                 |
| [src/App.tsx](src/App.tsx)                     | Checks the session and selects the signed-in or signed-out screen.                                       |
| [src/auth/](src/auth/)                         | Holds the sign-in and registration form and authentication requests.                                     |
| [src/tasks/screens/](src/tasks/screens/)       | Holds the signed-in shell and logout, task list, and detail/editor screens.                              |
| [src/tasks/components/](src/tasks/components/) | Holds shared task UI, including the form, list row, and action buttons.                                  |
| [src/tasks/api.ts](src/tasks/api.ts)           | Reads and writes tasks. Mutations include a CSRF token.                                                  |
| [src/theme/](src/theme/)                       | Holds plain global CSS, shared Chakra style props and design tokens. Chakra supplies the baseline reset. |
| [src/utils/](src/utils/)                       | Holds shared utilities and their Jest tests.                                                             |
| [vite.config.ts](vite.config.ts)               | Configures the frontend build and the local API proxy target.                                            |

The browser uses `/` for the main screen and `/tasks/<uuid>` for detail. Ordinary links change the URL and React interprets the location after loading. A direct detail link or reload runs the same session and task requests.

Each list row has a completion checkbox and a Chakra quick-actions menu. The menu's Edit action opens the detail editor via `?edit=1`. List and detail controls share the same CSRF-protected completion and deletion requests.

## Backend and storage

| File                                                             | Responsibility                                                                                                                      |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [backend/public/index.php](backend/public/index.php)             | Boots the Symfony kernel and handles the HTTP request.                                                                              |
| [backend/config/routes.yaml](backend/config/routes.yaml)         | Imports routes declared on the controllers.                                                                                         |
| [backend/src/AuthController.php](backend/src/AuthController.php) | Registers accounts, verifies password hashes, issues CSRF tokens, reports the current session, and invalidates a session on logout. |
| [backend/src/Csrf.php](backend/src/Csrf.php)                     | Compares the session token with the mutation request header.                                                                        |
| [backend/src/TodoController.php](backend/src/TodoController.php) | Authorizes and validates task requests, executes owner-scoped queries, and allocates task keys.                                     |
| [backend/src/Database.php](backend/src/Database.php)             | Creates PDO connections from the database environment variables.                                                                    |
| [backend/migrate.php](backend/migrate.php)                       | Applies new ordered SQL migration files and records them in PostgreSQL.                                                             |
| [openapi.yaml](openapi.yaml)                                     | Describes request and response contracts for the current routes.                                                                    |

The browser first asks `/api/auth/me` for the current account. Successful login and registration regenerate the session identifier and clear the previous CSRF token. A mutation obtains a token from `GET /api/auth/csrf` and sends it in `X-CSRF-Token`. The client receives the public user ID and username. The password hash stays server-side.

The `users` table stores account identity, password hash, and the per-user task counter. The `todos` table stores a UUID, owner, human-readable key, sequence number, title, description, and completion state. Access to a task by UUID also requires the authenticated owner. A foreign task and a missing task both return `404`. Edits accept only title, description, and the boolean completion state. Deleting a task leaves its owner's counter unchanged. See the [key allocation ADR](docs/adr/0001-task-persistence-and-keys.md).

## Configuration and operational limits

| Setting                                                          | Effect                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TODO_KEY_PREFIX`, `TODO_KEY_DIGITS`                             | Compose passes these to the API. Defaults are `ZEN` and `5`. Nonempty prefix values must be one to ten uppercase ASCII letters. Nonempty widths must be an integer from 1 to 18. Existing identifiers and counters persist across format changes. |
| `DATABASE_DSN`, `DATABASE_USER`, `DATABASE_PASSWORD`             | PDO connection settings in the API container. Keep them aligned with the database service in [compose.yaml](compose.yaml).                                                                                                                        |
| `PHP_CLI_SERVER_WORKERS`                                         | Controls the PHP development server workers. Compose uses four so concurrent requests can reach the application.                                                                                                                                  |
| [Symfony session config](backend/config/packages/framework.yaml) | Sets the `zentask_session` cookie name, HttpOnly, SameSite=Lax, and automatic Secure behavior based on the request.                                                                                                                               |
| [Playwright config](playwright.config.ts)                        | Points tests at the local Vite origin and starts Vite when needed. The API and database must already be running.                                                                                                                                  |

The API container runs migrations on startup. PostgreSQL data survives restarts in the Compose `db-data` volume. The development credentials, PHP built-in HTTP server, and local Symfony sessions describe a single-instance development setup. A hosted deployment needs its own TLS, secret storage, production server, and session strategy.

See the [README](README.md) for running the application and its tests.
