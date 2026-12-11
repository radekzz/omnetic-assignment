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
- **PHPUnit** functional tests use Symfony's KernelBrowser with a random client IP per test, so rate-limit buckets stay isolated. The bootstrap refuses any database whose name does not end in `_test`.
- **Playwright** projects: `contract` (no browser), `desktop`, `mobile`, and `visual-*` (only with `PLAYWRIGHT_VISUAL=1`, set by `scripts/test-visual.sh`). Every test registers unique accounts.
- **Visual baselines** are not committed yet. See the README.

Details of what each layer proves are in [architecture.md](architecture.md#testing).
