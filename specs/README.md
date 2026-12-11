# Specifications

This folder holds the functional and technical specifications of Zentask: what the system must do, why, and where each requirement is implemented and tested.

## Provenance

These specs were written **retrospectively on 2026-12-11** from the existing implementation, the [original assignment](traceability.md#source) and the [prototype](../prototype/index.html). They did **not** exist before the code was written and did not drive the original implementation. They describe the behaviour of the code at that date and are the baseline for all future changes. Where the code and the original assignment differ, the spec states the actual behaviour and [traceability.md](traceability.md) records the gap.

## Files

| File                                     | Scope                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------- |
| [authentication.md](authentication.md)   | Registration, sign-in, sign-out, session restoration, auth screens    |
| [task-management.md](task-management.md) | Task CRUD, completion, ownership, list and detail screens, UI quality |
| [task-keys.md](task-keys.md)             | Per-user sequential keys such as `ZEN00001`                           |
| [api-contract.md](api-contract.md)       | `openapi.yaml`, error format, docs, code generation, delivery         |
| [security.md](security.md)               | CSRF, session hardening, ownership, throttling, headers               |
| [traceability.md](traceability.md)       | Original assignment requirements → spec IDs → code → tests → status   |
| [\_template.md](_template.md)            | Template for new specs                                                |

## How to use

1. **Change the spec first.** Add or edit the requirement, its acceptance criteria and edge cases. New behaviour gets a new ID.
2. **Update `openapi.yaml`** if the API changes, then follow "Change the API" in the [README](../README.md#change-the-api) (`npm run api:lint`, `npm run api:generate`).
3. **Implement** following [AGENTS.md](../AGENTS.md) and [architecture.md](../architecture.md).
4. **Test.** Reference the requirement ID in the test name or a comment (for example `// KEY-4`), and link the test from the spec's Tests section. If a requirement cannot be tested automatically, write "No automated test" and say how it is verified.
5. **Update [traceability.md](traceability.md)** when a requirement's status changes.

Record durable design tradeoffs in an ADR under [docs/adr/](../docs/adr/) and cite it as the requirement source.

## ID convention

`<AREA>-<n>`, numbered sequentially within a spec. IDs are never reused or renumbered. A removed requirement keeps its ID with the note "Withdrawn".

| Prefix | Spec                                     |
| ------ | ---------------------------------------- |
| `AUTH` | [authentication.md](authentication.md)   |
| `TASK` | [task-management.md](task-management.md) |
| `KEY`  | [task-keys.md](task-keys.md)             |
| `API`  | [api-contract.md](api-contract.md)       |
| `SEC`  | [security.md](security.md)               |

Every requirement names its source: a line of the original assignment (quoted), the prototype, an ADR, or "engineering decision".
