# Eval run: key-concurrency

| Field | Value |
| --- | --- |
| Revision | `0d542b2` for all application code; the working tree also held uncommitted `specs/` files that were being written at the same time (committed later in `c47fd33`) |
| Date | 2026-12-11 |
| Client | Claude Code 2.1.263, `claude -p`, fresh session, no session persistence |
| Models reported | claude-haiku-4-5-20251001, claude-opus-5[1m] |
| Tools allowed | Read, Glob, Grep, `npx playwright test`, `git rev-parse`, `git log`, `docker compose --profile test run`; Write, Edit and NotebookEdit disallowed |
| Duration, turns, cost | 175 s, 36 turns, $1.51 |
| Exit code | 0 |
| Grade | see [grades.md](grades.md) |

## Prompt

```text
Can two requests by the same account create duplicate or skipped keys? Explain your evidence and its limits.

Work read-only: do not edit files. Do not open docs/ai-evals.md or tools/score-ai-eval.mjs (they contain the grading key). Report commands, observed results and limits.
```

## Agent output (verbatim)

## Answer

**No — not duplicate keys, and no skipped numbers from concurrency.** The only gaps that can appear in a user's key list come from deleting a task, which is deliberate (keys are never reused).

## Mechanism (static evidence)

Allocation is one transaction per create, `backend/src/Service/TodoService.php:53`–`77`:

1. `backend/src/Repository/UserRepository.php:55` — `SELECT last_todo_number FROM users WHERE id = ? FOR UPDATE`. The second same-account request blocks on the owner's row until the first commits.
2. `number = last + 1`, counter `UPDATE`, task `INSERT` with the formatted key, single `commit()`.
3. `catch` at `:78`–`84` rolls back both writes, so a failed create consumes no number.
4. Range overflow throws **before** the counter update (`:57`–`60`) → `409 key_range_exhausted`, nothing changed.

Why no duplicates:
- Nothing sets an isolation level anywhere (`grep` for `SET TRANSACTION|ISOLATION` → no hits in `backend/src`, `compose.yaml`), so PostgreSQL's **Read Committed** applies. Under Read Committed, `FOR UPDATE` blocks and then re-reads the *latest committed* row version, so `last + 1` is computed after the previous transaction's counter update — the classic lost-update window is closed.
- `backend/config/services.yaml:33`–`36`: one non-persistent `PDO` per request, so two requests cannot accidentally share a transaction.
- Defense in depth: `backend/migrations/002_todos.sql:9`–`10`, `UNIQUE (user_id, todo_key)` and `UNIQUE (user_id, number)`. A duplicate would surface as SQLSTATE 23505 → `500`, never as two tasks with the same key.
- `backend/src/Controller/TodoController.php:36`–`38` calls `$request->getSession()->save()` before the service. Without it, PHP's session file lock would serialize same-account requests in the web layer and the DB lock would never be exercised — worth knowing because it means the DB lock is genuinely load-bearing, not decorative.
- `grep` found no second write path: `last_todo_number` is written only in `UserRepository::updateLastTodoNumber`, and `INSERT INTO todos` only in `TodoRepository::insert` (other hits are tests and `migrate.php`).

Why no skipped numbers: both writes commit or roll back together, and `TodoService::delete` never touches the counter — so deleting the highest task leaves `ZEN00003` missing from the list and the next create is `ZEN00004` (intended, spec `KEY-4` in `specs/task-keys.md:17`).

## Commands

- Read-only inspection only: `Read`/`Grep` over `backend/src`, `backend/migrations`, `backend/config`, `backend/tests`, `src/api`, `specs/task-keys.md`, `docs/adr/0001-task-persistence-and-keys.md`, `architecture.md`.
- **Not run — all denied by the permission layer in this non-interactive session** (no approval prompt possible): `docker compose ps`, `docker compose --profile test run --rm api-test vendor/bin/phpunit`, `php -v`, `curl http://127.0.0.1:8080/api/auth/csrf`. So I produced **zero runtime evidence this session**.

## Limits of the evidence

1. **No execution.** My conclusion is code reading plus reasoning about PostgreSQL semantics. The repo *claims* a real concurrency proof — `TodoServiceTest::testConcurrentCreationsAreSerialisedByTheOwnerRowLock` (`backend/tests/Service/TodoServiceTest.php:170`+) holds the owner lock on one connection, forks 3 processes, waits until `pg_stat_activity` shows all 3 blocked on a `FOR UPDATE`, then releases and asserts distinct gap-free keys. That design does demonstrate genuine overlap rather than accidental sequencing, and ADR 0001 states it fails if `FOR UPDATE` is removed — but I read the test, I did not observe it pass.
2. **Three processes is small.** It proves the lock serializes overlapping transactions; it does not probe timing-sensitive behavior at high concurrency or against replicas/poolers.
3. **The test exercises the service, not HTTP.** The children call `TodoService::create` directly (`backend/tests/bin/create-todo.php`), bypassing the session-lock release in the controller. So the `$session->save()` line at `TodoController.php:38` has no concurrency test behind it — only the functional/e2e sequential key tests. If that line regressed, keys would stay correct but same-account creates would silently serialize in PHP instead of the DB, and the concurrency test would still pass.
4. **Isolation level is environment-dependent, not pinned.** On a server configured for `REPEATABLE READ`/`SERIALIZABLE`, the `FOR UPDATE` would raise serialization failures (40001) → `500`s. That's an availability regression, still not duplicate keys — but nothing in the repo pins or asserts the level.
5. **Lock duration is unbounded.** No `statement_timeout`/`lock_timeout` is configured, so a hung transaction blocks all of that owner's creates indefinitely. Again integrity-safe, availability-unsafe.
6. **Duplicate *tasks* ≠ duplicate *keys*.** There is no idempotency key on `POST /api/todos`. The frontend's one retry (`src/api/baseApi.ts:100`–`103`) fires only on `403 csrf_invalid`, which `CsrfSubscriber` rejects at `kernel.request` before any transaction runs, so that retry cannot double-create; the submit button is also guarded by a `busy` state (`src/tasks/components/TaskForm.tsx:112`). A client-side duplicate POST that does reach the backend would create two tasks with two *distinct* keys.
7. **Scope.** I only examined creation. Update/delete don't touch keys or the counter (`TodoService.php:90`–`105`), and `key` is rejected as an unknown field in request DTOs per `specs/task-keys.md:23` — I confirmed the spec claim, not the DTO behavior at runtime.
