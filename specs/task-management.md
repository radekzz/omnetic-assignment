# Task management

## Context

A signed-in user manages their own tasks: create, list, open, edit, complete or reopen, and delete. The backend exposes `/api/todos` (see [api-contract.md](api-contract.md)). The frontend follows [prototype/index.html](../prototype/index.html). Keys are specified in [task-keys.md](task-keys.md).

## Requirements

| ID        | Requirement                                                                                                                                                                                    | Source                                                                          |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `TASK-1`  | Every task belongs to exactly one user. All task endpoints require a session (`401 unauthenticated` otherwise).                                                                                | Assignment: "Todos belong to users"                                             |
| `TASK-2`  | Create (`POST /api/todos`, `201`): `title` 1–200 Unicode characters after trimming, optional `description` up to 10,000 characters (default `""`), `completed` false.                          | Assignment: "full CRUD"; limits are an engineering decision                     |
| `TASK-3`  | List (`GET /api/todos`) returns all of the user's tasks in creation order.                                                                                                                     | Assignment: "full CRUD"; Frontend 2                                             |
| `TASK-4`  | Read (`GET /api/todos/{id}`) returns one task by UUID.                                                                                                                                         | Assignment: "full CRUD"                                                         |
| `TASK-5`  | Update (`PATCH /api/todos/{id}`) changes any non-empty subset of `title`, `description`, `completed`. Unknown fields, including `key`, return `422`.                                           | Assignment: "full CRUD"                                                         |
| `TASK-6`  | Completion is toggled in both directions with `PATCH {completed: true\|false}`.                                                                                                                | Assignment: "complete/incomplete"                                               |
| `TASK-7`  | Delete (`DELETE /api/todos/{id}`) returns `204`.                                                                                                                                               | Assignment: "full CRUD"                                                         |
| `TASK-8`  | A user can only see or touch their own tasks. Foreign, missing and malformed ids all return `404 not_found`.                                                                                   | Assignment: "a user can only ever see or touch their own todos"                 |
| `TASK-9`  | `/todos` shows all tasks of the user, grouped into to-do and completed sections, with a greeting, today's date, an empty state and an "Add task" action.                                       | Assignment, Frontend 2; Prototype                                               |
| `TASK-10` | Each row has a completion checkbox and a quick actions menu with Complete / Mark as incomplete, Edit and Delete. Delete asks for confirmation.                                                 | Assignment, Frontend 3; Prototype                                               |
| `TASK-11` | Clicking a task opens `/todos/:id`, which shows the full title, key and full description with Edit, Mark as completed / incomplete and Delete actions.                                         | Assignment, Frontend 4–5; Prototype                                             |
| `TASK-12` | `/todos/new` creates a task and `/todos/:id/edit` edits one. Saving or cancelling returns without duplicate history entries.                                                                   | Prototype; ADR 0003                                                             |
| `TASK-13` | All server state goes through RTK Query. Each screen renders loading, error and success states. Completion is optimistic and rolls back on failure.                                            | Assignment: "Stateful fetching"; ADR 0003                                       |
| `TASK-14` | Failed requests surface to the user: an alert with the server message, per-field validation errors, "Task not found." for `404`, and a redirect to `/login` on `401`.                          | Assignment: "Error handling"                                                    |
| `TASK-15` | Colours, typography and radii come from `src/theme/tokens.ts`. Shared style props live in `src/theme/prototypeStyles.ts`.                                                                      | Assignment: "Design tokens … live in `src/theme/tokens.ts`"                     |
| `TASK-16` | UI is built from reusable blocks: the in-house `Button`, `Card` and `Checkbox` in `src/components/ui/` over Chakra primitives, and task components (row, form, completion and delete buttons). | Assignment: "Component system: basic building blocks (Button, Checkbox, Card…)" |
| `TASK-17` | At least one utility function is covered by Jest (`formatDate`).                                                                                                                               | Assignment: "A tested utility function"                                         |

## Acceptance criteria

- `TASK-2`: `{"title": "  "}` returns `422` with a `title` error and leaves the key counter unchanged. 200 Czech characters are accepted, 201 are rejected.
- `TASK-6`: Ticking the checkbox moves the row to the completed section before the server answers. A `500` moves it back and shows an alert.
- `TASK-8`: User B gets `404` for GET, PATCH and DELETE of user A's task, and A's task is unchanged.
- `TASK-11`: A description with line breaks is shown in full with the line breaks preserved.

## Technical constraints

- Backend layers: controller → DTO → service → repository (ADR 0005). Every SQL statement includes `user_id = ?`.
- Frontend: React Router routes, RTK Query cache tags in `src/api/zentaskApi.ts`, never `window.location` navigation.

## Invariants

- `todos.user_id` never changes. A task's `id` and `key` are immutable.
- The list and detail caches show the same server state after every mutation settles.

## Edge cases

- Invalid UTF-8 and NUL characters are rejected with `422`. Lengths count Unicode characters, not bytes.
- Toggling a task that was deleted elsewhere (`404`) removes the stale row.
- Two quick toggles on different rows both persist. A full edit is applied only after the server confirms it.

## Implementation

- `TASK-1`–`TASK-8`: [TodoController](../backend/src/Controller/TodoController.php), [TodoService](../backend/src/Service/TodoService.php), [TodoRepository](../backend/src/Repository/TodoRepository.php), [CreateTodoRequest](../backend/src/Dto/CreateTodoRequest.php), [UpdateTodoRequest](../backend/src/Dto/UpdateTodoRequest.php), [TodoFields](../backend/src/Dto/TodoFields.php), [002_todos.sql](../backend/migrations/002_todos.sql)
- `TASK-9`, `TASK-10`: [TaskList.tsx](../src/tasks/screens/TaskList.tsx), [TaskRow.tsx](../src/tasks/components/TaskRow.tsx)
- `TASK-11`, `TASK-12`: [TaskScreen.tsx](../src/tasks/screens/TaskScreen.tsx), [TaskDetail.tsx](../src/tasks/screens/TaskDetail.tsx), [NewTask.tsx](../src/tasks/screens/NewTask.tsx), [TaskForm.tsx](../src/tasks/components/TaskForm.tsx), [TaskCompletionButton.tsx](../src/tasks/components/TaskCompletionButton.tsx), [TaskDeleteButton.tsx](../src/tasks/components/TaskDeleteButton.tsx), [navigation.ts](../src/routes/navigation.ts)
- `TASK-13`, `TASK-14`: [baseApi.ts](../src/api/baseApi.ts), [zentaskApi.ts](../src/api/zentaskApi.ts), [errors.ts](../src/api/errors.ts)
- `TASK-15`: [tokens.ts](../src/theme/tokens.ts), [prototypeStyles.ts](../src/theme/prototypeStyles.ts)
- `TASK-16`: [src/components/ui/](../src/components/ui/) ([Button.tsx](../src/components/ui/Button.tsx), [Card.tsx](../src/components/ui/Card.tsx), [Checkbox.tsx](../src/components/ui/Checkbox.tsx), [index.ts](../src/components/ui/index.ts)), used by every screen that renders a card or a prototype button, plus [src/tasks/components/](../src/tasks/components/)
- `TASK-17`: [formatDate.ts](../src/utils/formatDate.ts)

## Tests

- `TASK-1`: [TodoCrudTest](../backend/tests/Functional/TodoCrudTest.php) `testTaskRoutesRequireASignedInUser`
- `TASK-2`–`TASK-7`: TodoCrudTest `testCreateReadUpdateDelete`, `testInvalidCreationIsRejected`, `testInvalidUpdateIsRejected`, `testTitleLengthCountsUnicodeCharacters`, `testDescriptionLengthCountsUnicodeCharacters`, `testNulCharactersAreRejected`, `testInvalidUtf8IsRejected`; [api.contract.spec.ts](../e2e/contract/api.contract.spec.ts) `'task lifecycle: create, list, get, update, delete'`, `'create and update reject invalid payloads with 422'`; [api.spec.ts](../e2e/api.spec.ts) `'exercises the full session and task API contract'`
- `TASK-8`: [TodoIsolationTest](../backend/tests/Functional/TodoIsolationTest.php) `testAnotherUserCannotReadChangeOrDeleteATask`, `testMalformedIdsAreNotFound`; contract `'malformed and foreign task identifiers return 404'`; [journey.spec.ts](../e2e/journey.spec.ts) `'a second account cannot see another user’s task in the UI'`
- `TASK-9`: [tasks.test.tsx](../src/tasks/tasks.test.tsx) `'shows the loading state, then the grouped tasks'`, `'shows the empty state'`
- `TASK-10`: [tasks.spec.ts](../e2e/tasks.spec.ts) `'creates and persists tasks with isolated, sequential keys'` (menu Edit, Complete, Delete with dismissed and accepted confirmation)
- `TASK-11`, `TASK-12`: journey.spec.ts `'a user goes through the whole task lifecycle with working URLs and history'`; [routes.test.tsx](../src/routes/routes.test.tsx) `'renders the editor on the edit route'`, `'saving the editor returns to the detail with the server version'`, `'list → new → create returns to the list without a duplicate entry'`, `'detail → edit → cancel → back goes to the list'`; tasks.test.tsx `'deleting a task from the detail removes it from the list'`
- `TASK-13`: tasks.test.tsx `'shows the loading state, then the task'`, `'creating a task refetches the list'`, `'flips the checkbox before the server responds'`, `'rolls back and shows an error when the server fails'`, `'updates the detail optimistically and rolls back on failure'`, and the `'optimistic completion edge cases'` group
- `TASK-14`: tasks.test.tsx `'shows an error when the list cannot be loaded'`, `'shows "Task not found." for a 404'`, `'shows a load error for a 500'`, `'shows validation errors from the server when creating'`; routes.test.tsx `'an expired session on a task request sends the user to /login'`; [errors.test.ts](../src/api/errors.test.ts)
- `TASK-15`: [prototype-parity.spec.ts](../e2e/prototype-parity.spec.ts) `'task list, new task form and detail'`; [visual.spec.ts](../e2e/visual/visual.spec.ts) `'signed-in screens'`
- `TASK-16`: [ui.test.tsx](../src/components/ui/ui.test.tsx) `'maps each variant to its prototype style'`, `'forwards Chakra button props'`, `'Card renders the prototype card and takes overrides'`, `'Checkbox has an accessible name and reports changes'`; their use on the screens is covered by the tests above and by prototype-parity.spec.ts and visual.spec.ts
- `TASK-17`: [formatDate.test.ts](../src/utils/formatDate.test.ts) `'formats the date shown in the task list header'`

## Open questions

- The component system covers the prototype's cards, its primary, secondary and back buttons, and the row checkbox. Menus, fields, inputs and the one-off buttons (log out, completion toggle, password toggle, login/register switch, quick-actions trigger) are still Chakra primitives with shared style props. See [traceability.md](traceability.md).
- No pagination, sorting or filtering. The list loads all tasks at once.
- Delete confirmation uses `window.confirm`, not an in-app dialog.
