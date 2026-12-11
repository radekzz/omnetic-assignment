---
name: zentask-api-contract
description: Change or verify the Zentask HTTP API contract (openapi.yaml), the generated RTK Query client, and the backend implementation so all three stay consistent.
---

Use when a task adds or changes an endpoint, request or response field, status code, error code, validation limit, or security requirement, or when asked to check that the API matches its documentation.

Read [specs/api-contract.md](../../../specs/api-contract.md) and the "Change the API" steps in the [README](../../../README.md). The contract is [openapi.yaml](../../../openapi.yaml). Never edit `src/api/generated/`.

## Steps

1. Update the relevant spec in `specs/` first: requirement ID, acceptance criteria, edge cases.
2. Edit `openapi.yaml`: unique `operationId`, tag, named schemas, shared error responses, `security` (`sessionCookie`, plus `csrfToken` on mutations), limits that match the backend DTOs.
3. Run `npm run api:lint` and `npm run api:generate`. Review the generated diff for unintended type changes.
4. Implement the backend (DTO → service → repository → controller) and adjust cache rules in `src/api/zentaskApi.ts` if needed.
5. Add PHPUnit coverage and a scenario in `e2e/contract/api.contract.spec.ts` for every new status code.

## Required checks

`npm run api:lint`, `npm run api:check` (after committing the generated client), `npm run typecheck`, `npm test`, the backend PHPUnit suite, and `npm run api:contract:test` against the running stack.

## Output

The changed operations and statuses, the generated-client diff summary, the commands with their real results, and any documented status that is not exercised over HTTP, with the reason.
