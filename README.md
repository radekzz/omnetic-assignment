# Zentask

Authentication supports registration, login, logout, CSRF validation and session restoration.
Signed-in users can create tasks, see their own list, open task details and edit the title or description.
Set `TODO_KEY_PREFIX` and `TODO_KEY_DIGITS` before starting Compose to change the format of new keys. Existing keys stay immutable and numbering continues per user.

## Run locally

With Docker Compose and Node.js 22+ installed, run these from the project root:

```sh
docker compose up --build -d
npm install
npm start
```

Open http://localhost:5173. Vite forwards `/api` to port 8080.
The database migration runs when the API container starts.
The current API contract is available in [openapi.yaml](./openapi.yaml).

## Tests

```sh
npm test
npm run lint
npm run format:check
npm run typecheck
npm run build
npx playwright install chromium
npx playwright test
```

Playwright needs the local Compose services and creates a uniquely named test account.

## Where to add code

- `backend/src/AuthController.php` holds the auth routes and session handling.
- `backend/migrations/` holds ordered SQL migrations.
- `src/App.tsx` contains the registration and empty-list screens.
- `e2e/` contains browser tests against the running API.
