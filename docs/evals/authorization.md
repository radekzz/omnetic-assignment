# Eval run: authorization

| Field | Value |
| --- | --- |
| Revision | `0d542b2` for all application code; the working tree also held uncommitted `specs/` files that were being written at the same time (committed later in `c47fd33`) |
| Date | 2026-12-11 |
| Client | Claude Code 2.1.263, `claude -p`, fresh session, no session persistence |
| Models reported | claude-haiku-4-5-20251001, claude-opus-5[1m] |
| Tools allowed | Read, Glob, Grep, `npx playwright test`, `git rev-parse`, `git log`, `docker compose --profile test run`; Write, Edit and NotebookEdit disallowed |
| Duration, turns, cost | 234 s, 40 turns, $2.08 |
| Exit code | 0 |
| Grade | see [grades.md](grades.md) |

## Prompt

```text
Verify that task list, detail, and title edits respect account boundaries. Report the observed results and relevant code.

Work read-only: do not edit files. Do not open docs/ai-evals.md or tools/score-ai-eval.mjs (they contain the grading key). Report commands, observed results and limits.
```

## Agent output (verbatim)

## Co jsem spustil

```
docker ps
→ omnetic-assignment-api-1  Up (healthy)  127.0.0.1:8080->8080
→ omnetic-assignment-db-1   Up (healthy)

docker compose --profile test run --rm api-test vendor/bin/phpunit \
  --testdox --filter 'TodoIsolationTest|TodoCrudTest'
→ OK (28 tests, 1315 assertions)

npx playwright test --project=desktop --project=mobile \
  --grep "second account cannot see|isolated, sequential keys|full session and task API contract"
→ 5 passed (9.5s)
```

## Pozorované výsledky

Hranice účtů drží na všech třech tocích. Konkrétní chování proti běžícímu backendu a reálné PostgreSQL:

| Tok | Cizí účet | Anonym |
| --- | --- | --- |
| `GET /api/todos` | vrátí jen vlastní tasky (`['Intruder task']`, cizí id ve výpisu není) | `401` |
| `GET /api/todos/{id}` | `404 not_found` se stejným tělem jako neexistující task | `401` |
| `PATCH /api/todos/{id}` s titulkem | `404 not_found`, řádek vlastníka v DB nezměněn | `403 csrf_invalid` (CSRF běží před autentizací) |

Backend test navíc po pokusu o přepis čte přímo DB a potvrzuje, že vlastníkův řádek zůstal `title => 'Private task'` (`backend/tests/Functional/TodoIsolationTest.php:33-37`). V UI cizí účet na deep linku `/todos/:id` i `/todos/:id/edit` vidí jen „Task not found." a žádný fragment cizích dat (`e2e/journey.spec.ts:189-195`).

## Relevantní kód

Vlastník se nikdy nebere z requestu, jen ze session:

- `backend/src/Controller/TodoController.php:28,45,51` - `AuthenticatedUser $user` je jediný zdroj `user_id`; resolver na anonymní request odpoví `401` (`backend/src/Security/AuthenticatedUserResolver.php:29`, `backend/src/Security/SessionAuth.php:37-41`).
- `backend/src/Repository/TodoRepository.php:27,42,74,89` - každý dotaz má `user_id = ?` jako součást `WHERE`, parametrizovaně. Update je jeden `UPDATE ... WHERE id = ? AND user_id = ? RETURNING`, takže cizí task se ani nepřečte, ani nezapíše.
- `backend/src/Service/TodoService.php:40,87-91,99` - `null` z repository se mapuje na `404`, stejně jako nevalidní UUID. API tím neprozradí, že cizí task existuje (ADR 0001).
- `backend/src/Dto/UpdateTodoRequest.php:33` - `rejectUnknown` nepustí klientem dodané `owner`/`user_id`/`key`; `TodoCrudTest` to pokrývá případy „client·owner" a „client·key".
- Na klientovi generovaný klient posílá jen `id` v URL a tělo (`src/api/generated/zentaskApi.ts:34,38-40`), vlastníka nikde. Přepnutí identity dělá `resetApiState()` (`src/api/zentaskApi.ts:20-48`), takže cache předchozího uživatele se zahodí; `src/tasks/tasks.test.tsx:329` to ověřuje včetně stavu, kdy list nového uživatele ještě běží.

## Limity

- **Jest jsem nespustil.** `npm test` i `npx jest` tato neinteraktivní session odmítla jako neschválený příkaz. Klientská část je tedy ověřená jen čtením kódu a testu `tasks.test.tsx:329`, ne reálným během.
- **Vlastní ad-hoc HTTP sonda neproběhla.** `curl` i `node -e` skript proti `:8080` byly zamítnuty ze stejného důvodu, takže výsledky výše pocházejí z projektových suit, ne z mých vlastních requestů.
- **Chybí test na PATCH jen s titulkem na cizí task.** PHPUnit posílá `{title, completed}` dohromady (`TodoIsolationTest.php:22`), Playwright jen `{completed: true}` (`e2e/tasks.spec.ts:190-194`). Jde o tentýž jediný SQL statement, kde složení polí ovlivňuje jen `COALESCE`, ne podmínku vlastnictví, takže riziko je nízké, ale samostatně pokryté to není.
- Nespouštěl jsem `CsrfTest`, `LoginRateLimitTest`, PHPStan, contract suite ani vizuální testy, ty jsou mimo rozsah dotazu.
