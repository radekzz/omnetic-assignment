# Testing

| Layer           | Command                                                                      | Needs                           |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------- |
| Static          | `npm run lint && npm run format:check && npm run typecheck`                  | Node 22.13+                     |
| API contract    | `npm run api:lint`, `npm run api:check`                                      | Node                            |
| Frontend        | `npm test`                                                                   | Node                            |
| Backend static  | `docker compose --profile test run --rm api-test vendor/bin/phpstan analyse` | Docker                          |
| Backend         | `docker compose --profile test run --rm api-test vendor/bin/phpunit`         | Docker (uses `zentask_test`)    |
| Contract (HTTP) | `npm run api:contract:test`                                                  | `docker compose up -d`          |
| Browser         | `npm run test:e2e` (desktop + mobile)                                        | Compose stack, Chromium         |
| Visual          | `npm run test:visual` / `npm run test:visual:update`                         | Compose stack, Playwright image |

- **Jest** renders the real route table with a fresh store from `makeStore()`. A fake HTTP backend (`src/test/fakeBackend.ts`) replaces only `fetch`, and it can hold or fail individual requests to test loading, rollback and race conditions.
- **ESLint** also guards `AUTH-8`: `localStorage`, `sessionStorage` and `document.cookie` are errors in non-test code under `src/`, and `src/auth/webStorage.test.tsx` asserts the browser stays empty after a real sign-in, mutation and logout. To check the guard itself still fires, write a probe that uses all the evasive forms (the global, `window.localStorage`, `globalThis['sessionStorage']`, `document.cookie`, `const {cookie} = document`, and a computed access through a `'localStorage'` string) and lint it twice, then delete it: `npx eslint -c ./.eslintrc.json src/probe.ts` must report at least one `AUTH-8` error on every such line, and the same file as `src/probe.test.ts` must report no `AUTH-8` error at all (an unrelated `dot-notation` warning is expected).
- **PHPUnit** functional tests use Symfony's KernelBrowser with a random client IP per test, so rate-limit buckets stay isolated. The bootstrap refuses any database whose name does not end in `_test`.
- **Playwright** projects: `contract` (no browser), `desktop`, `mobile`, and `visual-*` (only with `PLAYWRIGHT_VISUAL=1`, set by `scripts/test-visual.sh`). Every test registers unique accounts.
- **Visual baselines** for Linux (desktop and mobile, 9 screens each) are committed in `e2e/visual/__screenshots__/`. CI fails if they are missing. Run `npm run test:visual` locally; it uses the same Playwright Docker image as CI.

Details of what each layer proves are in [architecture.md](architecture.md#testing).
