# ADR 0003: Server state in RTK Query, navigation in React Router

**Status:** Accepted.

## Context

The first version fetched data in `useEffect` hooks and kept the results in component state. Every screen repeated loading, error, abort, and cache-update code. Screens were chosen by parsing `window.location.pathname`, the editor was opened with `?edit=1`, and links reloaded the whole page. A task changed in the list was not reflected in an open detail without a reload, and nothing stopped data of a previous account from surviving a logout in memory.

## Decision

- **Redux Toolkit with RTK Query** holds all server state. There is exactly one `createApi` instance ([src/api/baseApi.ts](../../src/api/baseApi.ts)). Its endpoints are generated from `openapi.yaml` (see [ADR 0004](0004-openapi-contract-and-codegen.md)), and the application layer in [src/api/zentaskApi.ts](../../src/api/zentaskApi.ts) adds cache tags, the optimistic completion toggle, and the cache reset on identity change.
- Cache tags: the list provides `Todo/LIST` plus one `Todo/<id>` per item, the detail provides `Todo/<id>`, and the current user provides `Session`. Creating invalidates the list. Deleting invalidates the list and the task. Updating patches the list and detail caches optimistically, writes the server response into both, and undoes both patches on failure. Updates do not invalidate, so a second quick toggle is not overwritten by a refetch of the first.
- Login, registration, and logout call `resetApiState()`. Mounted hooks re-subscribe and refetch for the new session, and the previous user's tasks cannot be rendered for the next one.
- **React Router 7** (data router) defines `/login`, `/register`, `/todos`, `/todos/new`, `/todos/:id`, `/todos/:id/edit`, a catch-all Not Found page, and a redirect from `/`. `RequireAuth` and `PublicOnly` guards show a status line while the session query is pending, so neither protected content nor the login form flashes on refresh.
- Local UI state (password visibility, form errors, which row is busy) stays in components. The store has no slices of its own.

## Alternatives considered

- **TanStack Query** offers the same cache model. RTK Query was chosen because the official `@rtk-query/codegen-openapi` generator produces typed endpoints and hooks straight from the existing contract, which removes the hand-written request layer.
- **Hand-written hooks around `fetch`** were the status quo and the source of the duplication above.
- **A Redux slice for the session** would duplicate what `getCurrentUser` already caches.

## Consequences

Two runtime dependencies (`@reduxjs/toolkit`, `react-redux`) and `react-router` are added. Tests render the real route table with a fresh store and a fake HTTP backend, so they exercise the guards, cache, and CSRF logic instead of mocked hooks. `resetApiState` relies on RTK Query re-subscribing mounted hooks, which a Jest test covers (user A logs out, user B logs in on the same store).
