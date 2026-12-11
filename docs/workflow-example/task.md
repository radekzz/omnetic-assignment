# Task: enforce AUTH-8 (no client-side credential storage)

Spec: [specs/authentication.md](../../specs/authentication.md), requirement `AUTH-8`:
"Authentication state lives only in the server-side session. The client stores no tokens or credentials in `localStorage`, `sessionStorage` or readable cookies."

The spec's "Gaps" section says no automated check enforces this. Today it is verified by review only.

## Acceptance criteria

1. `npm run lint` fails if code under `src/` (excluding test files) references `localStorage`, `sessionStorage` or `document.cookie`. Use ESLint's built-in rules (for example `no-restricted-globals` and `no-restricted-properties`) in `.eslintrc.json`; do not add a dependency.
2. A Jest test signs in and out through the real app (`src/test/renderApp.tsx` and the fake backend) and asserts that `localStorage`, `sessionStorage` and `document.cookie` are empty afterwards, including after a CSRF-protected mutation.
3. `specs/authentication.md` and `specs/traceability.md` cite the new lint rule and test for `AUTH-8` and no longer list it as untested.
4. No production behaviour changes. All existing checks still pass.

## Out of scope

Cookie flags (`SEC-8`) and any backend change.
