# ADR 0001: Allocate task keys with a per-user PostgreSQL counter

**Status:** Accepted. This records the current implementation.

## Context

Task URLs need stable opaque identifiers. The assignment also calls for a human-readable key that is unique per user, starts with a configurable prefix, and uses a configurable numeric width. Concurrent requests must preserve allocation integrity. Existing task keys must remain stable when configuration changes.

## Decision

Store tasks with UUID primary keys and put the latest allocated number on the owning user row. For creation, the API releases the PHP session lock, starts a PostgreSQL transaction, locks the user row with `SELECT … FOR UPDATE`, calculates the next key, updates the counter, inserts the task, and commits both updates together. The schema has unique constraints on the owner and number pair and on the owner and key pair.

The application returns `409` when the next number exceeds the configured width. Raising the width can allow allocation to resume. Changing the prefix or width affects new keys only, and the sequence continues from the stored counter.

## Alternatives considered

- Computing the next number from the current task rows would couple allocation to record retention and require its own concurrency controls.
- A database sequence per user would complicate per-user lifecycle management and would move numbering into a database sequence, contrary to the assignment constraints.
- A separate counter table can isolate counter writes but adds another table and ownership relationship at the current scale.

## Consequences

Same-owner creation serializes on one row for the duration of a short transaction. Separate owners use different rows. If insertion fails, transaction rollback also undoes the counter update. Future deletion must preserve the counter to avoid reusing an issued number.

PHPUnit covers this against real PostgreSQL in [TodoServiceTest](../../backend/tests/Service/TodoServiceTest.php). The concurrency test holds the owner row lock on a separate connection, starts several processes that call `TodoService::create`, and waits until `pg_stat_activity` shows every one of them blocked on that lock. Only then does it release the lock and assert gap-free sequential keys and the final counter. Removing `FOR UPDATE` makes this test fail. Other tests force an insert failure with a conflicting row and assert that the counter rolled back, exhaust the key range and assert `409` with no changes, and delete the newest task and assert that its key is not reused.

See the [task service](../../backend/src/Service/TodoService.php), [user repository](../../backend/src/Repository/UserRepository.php), [task schema](../../backend/migrations/002_todos.sql), and [architecture overview](../../architecture.md).
