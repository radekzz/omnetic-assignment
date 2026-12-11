# Task keys

## Context

Every task has a human-readable, Jira-like key such as `ZEN00001` next to its opaque UUID. Keys are allocated per user by application code from a counter on the user row. The design is recorded in [ADR 0001](../docs/adr/0001-task-persistence-and-keys.md).

## Requirements

| ID      | Requirement                                                                                                                                                                      | Source                                                                                                                    |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `KEY-1` | A key is the configured prefix followed by the task number left-padded with zeros to the configured digit count, e.g. `ZEN00001`.                                                | Assignment: "Each todo gets a Jira-like key (e.g. `ZEN00001`)"                                                            |
| `KEY-2` | Prefix and digit count come from backend config `TODO_KEY_PREFIX` (1–10 letters `A-Z`, default `ZEN`) and `TODO_KEY_DIGITS` (1–18, default `5`). Invalid values fail at startup. | Assignment: "prefix and digit count are set in backend config"                                                            |
| `KEY-3` | Numbers are per user and sequential: a user's first task gets 1, each new task the previous number + 1, independent of other users.                                              | Assignment: "Keys are per user, sequential"                                                                               |
| `KEY-4` | Keys are unique per user and never reused, also after the task with the highest number is deleted.                                                                               | Assignment: "unique and never reused"                                                                                     |
| `KEY-5` | Numbers are generated in application code from `users.last_todo_number`, locked with `SELECT … FOR UPDATE`. No auto-increment, sequence, trigger or stored procedure is used.    | Assignment: "Generate them in application code: no DB auto-increment, sequences, triggers or stored procedures"; ADR 0001 |
| `KEY-6` | Counter update and task insert are one transaction. Any failure rolls back both, so a failed create consumes no number.                                                          | ADR 0001                                                                                                                  |
| `KEY-7` | When the next number does not fit the configured digits, creation returns `409 key_range_exhausted` and changes nothing.                                                         | ADR 0001                                                                                                                  |
| `KEY-8` | Changing prefix or digits affects new keys only. Existing keys stay unchanged and numbering continues from the stored counter.                                                   | ADR 0001                                                                                                                  |
| `KEY-9` | Keys are server-controlled and immutable. Clients cannot set or change them (`key` in a request body is an unknown field, `422`).                                                | Engineering decision; AGENTS.md "Keep keys … server-controlled"                                                           |

## Acceptance criteria

- `KEY-3`: User A creates three tasks and gets `ZEN00001`–`ZEN00003`. User B's first task is `ZEN00001`.
- `KEY-4`: A deletes `ZEN00003`. A's next task is `ZEN00004`.
- `KEY-5`: Several concurrent creations by one user yield gap-free, distinct keys and a counter equal to the number of tasks.
- `KEY-7`: When the counter equals the largest number that fits (99999 for 5 digits), creating returns `409`; the counter is unchanged and no row is added.
- `KEY-8`: `ABC001`, `ABC002`, then prefix `XY`, 6 digits → `XY000003`.

## Technical constraints

- PostgreSQL 17, plain PDO. The `todos` table has `UNIQUE (user_id, number)` and `UNIQUE (user_id, todo_key)`.
- The create action saves and releases the PHP session before the transaction so concurrent requests of one user reach the database lock.
- 18 digits fit in `bigint`.

## Invariants

- For every user, `last_todo_number >= max(todos.number)` and never decreases.
- `todo_key` equals the format that was configured when the task was created. It is never rewritten.

## Edge cases

- Concurrent creations by one user serialise on the user row. Different users never block each other.
- Raising `TODO_KEY_DIGITS` after exhaustion lets allocation resume.
- Task UUIDs and user UUIDs use PostgreSQL `gen_random_uuid()`. That is an identifier default, not a key generator, and is outside `KEY-5`.

## Implementation

- `KEY-1`, `KEY-2`: [TodoKeyFormat](../backend/src/Service/TodoKeyFormat.php), [services.yaml](../backend/config/services.yaml), [compose.yaml](../compose.yaml)
- `KEY-3`–`KEY-8`: [TodoService::create](../backend/src/Service/TodoService.php), [UserRepository](../backend/src/Repository/UserRepository.php) (`lockLastTodoNumber`, `updateLastTodoNumber`), [TodoController::create](../backend/src/Controller/TodoController.php), [001_users.sql](../backend/migrations/001_users.sql), [002_todos.sql](../backend/migrations/002_todos.sql)
- `KEY-9`: [CreateTodoRequest](../backend/src/Dto/CreateTodoRequest.php), [UpdateTodoRequest](../backend/src/Dto/UpdateTodoRequest.php), [TodoFields::rejectUnknown](../backend/src/Dto/TodoFields.php)

## Tests

- `KEY-1`: [TodoKeyFormatTest](../backend/tests/Unit/TodoKeyFormatTest.php) `testFormatsWithThePrefixAndPadding`, `testMaximumWidth`
- `KEY-2`: TodoKeyFormatTest `testEmptyConfigurationUsesTheDefaults`, `testInvalidConfigurationIsRejected`; [TodoServiceTest](../backend/tests/Service/TodoServiceTest.php) `testContainerServiceUsesTheConfiguredFormat`
- `KEY-3`: TodoServiceTest `testKeysAreIndependentPerUser`; [TodoKeyTest](../backend/tests/Functional/TodoKeyTest.php) `testKeysAreSequentialPerUserAndNeverReused`; [tasks.spec.ts](../e2e/tasks.spec.ts) `'creates and persists tasks with isolated, sequential keys'`
- `KEY-4`: TodoServiceTest `testDeletingTheNewestTaskDoesNotReuseItsKey`; TodoKeyTest `testKeysAreSequentialPerUserAndNeverReused`; tasks.spec.ts (deletes `ZEN00003`, next is `ZEN00004`)
- `KEY-5`: TodoServiceTest `testConcurrentCreationsAreSerialisedByTheOwnerRowLock` (fails without `FOR UPDATE`). The absence of sequences and triggers has no automated test; verified by review of `backend/migrations/`.
- `KEY-6`: TodoServiceTest `testFailedInsertRollsBackTheWholeTransaction`; TodoKeyTest `testFailedInsertRollsBackTheCounter`
- `KEY-7`: TodoServiceTest `testExhaustedRangeRollsBackWithoutChanges`; TodoKeyTest `testExhaustedKeyRangeIsRejected`; TodoKeyFormatTest `testNumbersOutsideTheRangeCannotBeFormatted`
- `KEY-8`: TodoServiceTest `testCustomPrefixAndWidthAreRespected`
- `KEY-9`: [TodoCrudTest](../backend/tests/Functional/TodoCrudTest.php) `testInvalidCreationIsRejected` (`client key` case), `testInvalidUpdateIsRejected` (`unknown field` case with `key`)

## Open questions

- Keys are unique per user, not globally. Two users both have `ZEN00001`; the UUID is the global identifier.
- There is no user deletion. If one is added, cascading task deletion is fine, because counters are per user.
