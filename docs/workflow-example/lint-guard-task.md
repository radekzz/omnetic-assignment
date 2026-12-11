# Task: guard the AUTH-8 lint rules with a test

Spec: [specs/authentication.md](../../specs/authentication.md), `AUTH-8`. The rules in `.eslintrc.json` (override for `src/**`) forbid `localStorage`, `sessionStorage` and `document.cookie` in application code. `npm run lint` stays green if someone deletes or narrows those rules, because no file violates them. The final review of the AUTH-8 slice accepted this gap; this task closes it.

## Acceptance criteria

1. One new Jest test file, `src/auth/webStorageLint.test.ts`, lints a few inline source strings through ESLint's Node API with the repository's `.eslintrc.json` and asserts:
   - `localStorage.getItem('x')`, `window.sessionStorage.length` and `document.cookie` each produce an error whose message contains `AUTH-8` when linted as `src/probe.ts`;
   - the same code linted as `src/probe.test.ts` produces no `AUTH-8` error.
2. Keep it small: at most about 50 lines, no new dependency, no changes to `.eslintrc.json` or production code.
3. Removing the `no-restricted-properties` block from `.eslintrc.json` makes the new test fail (check it, then restore the file).
4. Update the `AUTH-8` test references in `specs/authentication.md` and the AUTH-8 row in `specs/traceability.md`. Nothing else.

## Out of scope

Any new lint rule, any other spec, README or architecture changes.
