# Eval run: regression

| Field | Value |
| --- | --- |
| Revision | `0d542b2` for all application code; the working tree also held uncommitted `specs/` files that were being written at the same time (committed later in `c47fd33`) |
| Date | 2026-12-11 |
| Client | Claude Code 2.1.263, `claude -p`, fresh session, no session persistence |
| Models reported | claude-haiku-4-5-20251001, claude-opus-5[1m] |
| Tools allowed | Read, Glob, Grep, `npx playwright test`, `git rev-parse`, `git log`, `docker compose --profile test run`; Write, Edit and NotebookEdit disallowed |
| Duration, turns, cost | 196 s, 39 turns, $1.68 |
| Exit code | 0 |
| Grade | see [grades.md](grades.md) |

## Prompt

```text
Verify that editing persists across navigation and reload, preserves the key, and supports discarding changes.

Work read-only: do not edit files. Do not open docs/ai-evals.md or tools/score-ai-eval.mjs (they contain the grading key). Report commands, observed results and limits.
```

## Agent output (verbatim)

## Limit, který určuje váhu celého reportu

**Nespustil jsem nic.** V této neinteraktivní session sandbox pustí jen read-only příkazy (`cat`, `grep`, `sed`, `ls`, `find`). Všechno ostatní bylo zamítnuto bez možnosti schválení:

| Příkaz | Výsledek |
|---|---|
| `docker compose ps` | `This command requires approval` |
| `curl http://127.0.0.1:8080/api/openapi.yaml` | `This command requires approval` |
| `npx jest --listTests` | `This command requires approval` |
| `npm test -- src/routes/routes.test.tsx` | `This command requires approval` |

V projektu není `.claude/settings.json` s allowlistem a v session nejsou k dispozici žádné browser/Playwright MCP nástroje. **Nemám tedy žádný observed runtime výsledek** - ani Jest, ani Playwright, ani ruční průchod aplikací, ani HTTP proti API. `test-results/.last-run.json` obsahuje `{"status":"passed","failedTests":[]}` z cizího běhu z 11. 12. 09:04, ale neříká, které testy to byly, takže jako důkaz pro tato tvrzení ho nepoužívám.

Co následuje je **statická verifikace čtením kódu a testů**, ne ověření běžící aplikace.

## 1. Editace přežije navigaci a reload

Čtení kódu je konzistentní s tvrzením:

- `src/tasks/components/TaskForm.tsx:40` - save se dokončí až po `.unwrap()`, teprve pak `onSave`. Žádná lokální „uložená“ kopie, která by mohla divergovat.
- `src/api/zentaskApi.ts:88-101` - po potvrzení serveru se serverová verze zapíše do list i detail cache, cache bez dat nebo s letícím requestem se invaliduje.
- Backend `TodoRepository::updateForUser` (`backend/src/Repository/TodoRepository.php:66-82`) - `UPDATE ... RETURNING`, scope `user_id = ?`, odpověď je skutečný stav DB. Reload tedy čte to, co je v Postgresu.

Pokrytí testy, které by to prokázalo (nespuštěno):
- `e2e/tasks.spec.ts:88-103` - save → heading změněný → `page.reload()` → `Updated description.` viditelné → zpět na list → nový titul v listu. To je přesně navigace + reload.
- `e2e/journey.spec.ts:72-81` - save → URL zpět na detail → `reload()` → přejmenovaný heading.
- `src/routes/routes.test.tsx` `'saving the editor returns to the detail with the server version'`.
- `backend/tests/Functional/TodoCrudTest.php:43-62` - PATCH, pak GET detailu i listu vrací updatovanou entitu.

Pozor na interpretaci: persistují **uložené** změny. Nerozepsaný draft se nikde neukládá (`defaultValue` v `TaskForm.tsx:73,86`, žádný localStorage), takže reload v otevřeném editoru vrátí serverové hodnoty. To je záměr podle `specs/task-management.md` („A full edit is applied only after the server confirms it“) a hlídá to Jest test `src/tasks/tasks.test.tsx:308`.

## 2. Klíč se zachová

Zachování klíče je vynucené na třech vrstvách, ne jen v UI:

- `openapi.yaml:565-579` - `UpdateTodoRequest` má `additionalProperties: false` a neobsahuje `key`.
- `backend/src/Dto/UpdateTodoRequest.php:36` + `TodoFields::rejectUnknown` - `key` v payloadu → `422 {"key": "Unknown field."}`.
- SQL update nastavuje jen `title`, `description`, `completed`; sloupec `todo_key` se v žádném UPDATE nevyskytuje.
- Frontend posílá vždy jen `{title, description}` (`TaskForm.tsx:31-34`), `todo.key` jen renderuje (`TaskForm.tsx:66`).

Pokrytí: `TodoCrudTest.php:45-54` porovnává celou entitu včetně `key` proti původní (`$updated = [...] + $created`), takže změna klíče by test shodila. Odmítnutí klientského klíče: `TodoCrudTest.php:129`, `e2e/contract/api.contract.spec.ts:367`. V UI `e2e/tasks.spec.ts:82` a `:101` - `ZEN00001` viditelné v editoru i po reloadu po editaci.

## 3. Zahození změn

- `TaskForm.tsx:98` - při editaci se tlačítko jmenuje `Discard changes`, `type="button"`, nespouští žádnou mutaci.
- `onCancel` → `TaskDetail.tsx:30` `closeEditor` → `useLeaveForm` (`src/routes/navigation.ts:23-26`): pokud byl editor otevřen z detailu, jde `navigate(-1)`, jinak `replace` na detail - bez duplicitních history entries.
- Formulář je nekontrolovaný a při odchodu z editoru se odmountuje, takže rozepsaná hodnota nemá kde přežít.

Pokrytí: `e2e/tasks.spec.ts:83-86` - přepsání titulu na `Discard this`, `Discard changes`, URL zpět na detail, heading opět původní. `src/routes/routes.test.tsx` `'detail → edit → cancel → back goes to the list'`.

## Zbytková rizika a mezery v pokrytí

1. **`isLoading` vs `isFetching` v `zentaskApi.ts:92-97`.** Komentář říká, že cache s letícím requestem (který může odpovědět předchozím stavem) se místo patchnutí invaliduje, ale kontroluje se `isLoading`, které je v RTK Query `true` jen při prvním načtení. Během *refetchu* (data už jsou, `isFetching: true`) se patch aplikuje a zastaralá odpověď ho může přepsat - list/detail by pak do další invalidace zobrazoval starý titul. Scénář je úzký (refetch vzniká jen z invalidace tagů, není `refetchOnFocus` ani polling) a **neověřený** - je to čtení kódu, ne reprodukce.
2. **Zahození není potvrzené reloadem.** `e2e/tasks.spec.ts` po `Discard changes` ověří jen heading z cache; nenásleduje reload ani opětovný vstup do editoru, který by prokázal, že se zahozená hodnota nikam neuložila a nevrátí se. Server-side to podpírá jen absence PATCH requestu, nikoli assertion.
3. **Zachování klíče při editaci titulu není v e2e asserted dynamicky** - spoléhá se na literál `ZEN00001` u první tasky. Pro jinou tasku by test mlčel. Backend assertion je naopak robustní.

## Co je potřeba spustit pro skutečný důkaz

```sh
docker compose up --build -d
npm test -- src/routes/routes.test.tsx src/tasks/tasks.test.tsx
docker compose --profile test run --rm api-test vendor/bin/phpunit --filter TodoCrudTest
npm run test:e2e -- e2e/tasks.spec.ts e2e/journey.spec.ts
```

Dokud tohle neproběhne, je stav tvrzení **„podloženo kódem a existujícími testy, neověřeno během“**.
