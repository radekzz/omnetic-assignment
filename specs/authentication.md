# Authentication

## Context

Users register and sign in with a username and password. The browser holds only a server-side session cookie. The frontend derives the session from `GET /api/auth/me`. Throttling, CSRF and cookie hardening are specified in [security.md](security.md).

## Requirements

| ID        | Requirement                                                                                                                                                             | Source                                                       |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `AUTH-1`  | `POST /api/auth/register` creates an account and signs the user in (`201`, user body, session cookie).                                                                  | Assignment: "Auth is cookie-based: register, login, logout." |
| `AUTH-2`  | Usernames are trimmed, match `[A-Za-z0-9_.-]{1,40}` and are unique case-insensitively. A taken name returns `409 username_taken` with a `username` field error.         | Engineering decision, ADR 0005 (case-insensitivity)          |
| `AUTH-3`  | Passwords are 8–72 bytes without NUL and are stored as bcrypt hashes (cost 13).                                                                                         | Engineering decision (bcrypt reads at most 72 bytes)         |
| `AUTH-4`  | `POST /api/auth/login` matches the username case-insensitively after trimming, returns `200` with the stored spelling, and rotates the session id.                      | Assignment: "register, login, logout"; ADR 0005              |
| `AUTH-5`  | Wrong password, unknown username, a missing or unusable password and a non-object body all return the same `401 invalid_credentials`. Unknown login fields are ignored. | Engineering decision                                         |
| `AUTH-6`  | `POST /api/auth/logout` invalidates the session and returns `204`, also when nobody is signed in.                                                                       | Assignment: "register, login, logout"                        |
| `AUTH-7`  | `GET /api/auth/me` returns the current user, or `401 unauthenticated`. It does not open a database connection.                                                          | Engineering decision, ADR 0005                               |
| `AUTH-8`  | Authentication state lives only in the server-side session. The client stores no tokens or credentials in `localStorage`, `sessionStorage` or readable cookies.         | Assignment: "No tokens in `localStorage`"                    |
| `AUTH-9`  | The app has `/login` and `/register` pages matching the prototype, with field errors, server messages and a password visibility toggle.                                 | Assignment, Frontend 1; Prototype                            |
| `AUTH-10` | Protected routes redirect anonymous users to `/login` and return them to the original same-origin path after sign-in. Signed-in users visiting `/login` go to `/todos`. | ADR 0003                                                     |
| `AUTH-11` | Sign-in, registration and logout reset the client cache, so one user's tasks are never rendered for the next user.                                                      | ADR 0003                                                     |

## Acceptance criteria

- `AUTH-1`: Registering `alice` returns `201 {id, username}`. A following `GET /api/auth/me` with the same cookie returns `alice`.
- `AUTH-2`: Registering `Alice` after `alice` returns `409 username_taken`. `"  bob "` is stored as `bob`.
- `AUTH-5`: An unknown user, a wrong password and an over-long password all return `401 {code: invalid_credentials, message: "Invalid username or password."}` and leave the session anonymous.
- `AUTH-6`: After logout, `GET /api/auth/me` with the old cookie returns `401`.
- `AUTH-10`: Visiting `/todos/<id>` signed out shows `/login`. After signing in, the browser is at `/todos/<id>`. A `from` of `//evil.example` falls back to `/todos`.

## Technical constraints

- Symfony session, cookie `zentask_session` (see `SEC-8`). No Symfony Security bundle (ADR 0005).
- `/api/auth/csrf`, `/api/auth/me` and `/api/auth/logout` must work without a database connection.

## Invariants

- At most one account per lowercased username (unique index `users_username_lower_key`).
- The session stores the user id and username only, never the password hash.

## Edge cases

- Registration race on the same name: the unique index rejects the second insert, mapped to `409`.
- Unknown usernames verify a dummy bcrypt hash so they take comparable time (`SEC-7`).
- A session check that fails with a non-401 error shows an error, not the login form.

## Implementation

- `AUTH-1`–`AUTH-7`: [AuthController](../backend/src/Controller/AuthController.php), [AccountService](../backend/src/Service/AccountService.php), [RegisterRequest](../backend/src/Dto/RegisterRequest.php), [LoginRequest](../backend/src/Dto/LoginRequest.php), [UserRepository](../backend/src/Repository/UserRepository.php), [SessionAuth](../backend/src/Security/SessionAuth.php), [AuthenticatedUserResolver](../backend/src/Security/AuthenticatedUserResolver.php), migrations [001](../backend/migrations/001_users.sql) and [003](../backend/migrations/003_username_case_insensitive.sql)
- `AUTH-8`: [framework.yaml](../backend/config/packages/framework.yaml), [session.ts](../src/auth/session.ts), [baseApi.ts](../src/api/baseApi.ts) (CSRF token in module memory); enforced by the `no-restricted-globals`, `no-restricted-properties` and `no-restricted-syntax` rules for `src/**` in [.eslintrc.json](../.eslintrc.json). They cover the global, member access (`window.localStorage`, `document.cookie`), destructuring (`const {cookie} = document`) and the bare `'localStorage'`/`'sessionStorage'` strings a computed access would need. The `cookie` property restriction is deliberately object-independent, so an unrelated `headers.cookie` in `src/` also trips it: disable it on that line with a reason rather than narrowing the rule. What lint cannot see is a computed access whose name is not a visible `'localStorage'`/`'sessionStorage'` literal - `document['cook' + 'ie']`, or `const key = 'cookie'; document[key]`, which no rule here catches. `src/auth/webStorage.test.tsx` is a runtime backstop for those only on the flows it exercises (sign-in, task creation, logout).
- `AUTH-9`: [AuthForm.tsx](../src/auth/AuthForm.tsx)
- `AUTH-10`: [guards.tsx](../src/routes/guards.tsx), [navigation.ts](../src/routes/navigation.ts), [routes.tsx](../src/routes/routes.tsx)
- `AUTH-11`: [zentaskApi.ts](../src/api/zentaskApi.ts)

## Tests

- `AUTH-1`: [AuthTest](../backend/tests/Functional/AuthTest.php) `testRegistrationSignsInAndRestoresTheSession`; [api.contract.spec.ts](../e2e/contract/api.contract.spec.ts) `'register, current user, duplicate username, logout, and login'`; [registration.spec.ts](../e2e/registration.spec.ts) `'registers, restores the session and prevents duplicate accounts'`
- `AUTH-2`: AuthTest `testRegistrationTrimsTheUsername`, `testDuplicateUsernameIsRejected`, `testUsernamesAreUniqueRegardlessOfCase`, `testInvalidRegistrationListsFieldErrors`, `testRegistrationRejectsUnknownProperties`; contract `'register rejects invalid payloads with 422'`
- `AUTH-3`: AuthTest `testRegistrationSignsInAndRestoresTheSession` (hash stored), `testInvalidRegistrationListsFieldErrors`. Bcrypt cost: no automated test.
- `AUTH-4`: AuthTest `testLoginRotatesTheSessionAndReturnsTheUser`, `testLoginTrimsTheUsername`, `testUsernamesAreUniqueRegardlessOfCase`
- `AUTH-5`: AuthTest `testInvalidCredentialsAreRejectedUniformly`; contract `'login: invalid credentials, then 429 with Retry-After'`
- `AUTH-6`: AuthTest `testLogoutInvalidatesTheSession`, `testLogoutSucceedsWithoutASignedInUser`; contract `'anonymous requests: CSRF token, 401 with a valid token, and logout'`
- `AUTH-7`: AuthTest `testCsrfAndMeDoNotOpenADatabaseConnection`; [routes.test.tsx](../src/routes/routes.test.tsx) `'renders a deep link directly when a session exists'`, `'shows the session error when the check fails'`
- `AUTH-8`: [webStorage.test.tsx](../src/auth/webStorage.test.tsx) `'signing in, mutating and logging out stores nothing in the browser'` (sign-in, a CSRF-protected create and logout through the real app, then `localStorage`, `sessionStorage` and `document.cookie` are empty and no write was attempted), `'the assertion itself notices a token in web storage or a readable cookie'`; `npm run lint` fails on `localStorage`, `sessionStorage` or `document.cookie` in non-test code under `src/` (see [.eslintrc.json](../.eslintrc.json)); [webStorageLint.test.ts](../src/auth/webStorageLint.test.ts) `'<probe> is a lint error in application code'` (one per probe), `'the same code is allowed in a test file'` guard those rules themselves, because no file violates them and lint alone would stay green if they were deleted. It lints five probes - `localStorage.getItem('x')`, `window.sessionStorage.length`, `document.cookie`, `const {cookie} = document` and a bare `'localStorage'` literal - through ESLint's Node API with this repository's `.eslintrc.json`, and asserts that each is reported by the rule it belongs to (`no-restricted-globals`, `no-restricted-properties`, `no-restricted-syntax`) for `src/probe.ts` and by none of them for `src/probe.test.ts`. So deleting any of the three blocks fails a test. It is not a full mutation guard. Individual entries can still be changed while the test stays green: ones the probes do not exercise (the `sessionStorage` global, the `localStorage` property, the destructuring selectors for `localStorage`/`sessionStorage`) can be dropped, and even ones they do exercise can be narrowed with an `object` restriction - `{object: 'document', property: 'cookie'}` still reports `document.cookie` while silently losing the object-independence described above. All three cover client-side code only. The fake backend sends no `Set-Cookie`, so whether the real session cookie is readable from JavaScript is `SEC-8` and still rests on review of `framework.yaml`.
- `AUTH-9`: routes.test.tsx `'shows field errors for a taken username'`, `'shows the server message for a rate-limited login'`; [prototype-parity.spec.ts](../e2e/prototype-parity.spec.ts) `'login and register screens'`
- `AUTH-10`: routes.test.tsx `'sends anonymous visitors to /login and back to the deep link after login'`, `'keeps the return path when switching to registration'`, `'redirects a signed-in user away from /login'`; [navigation.test.ts](../src/routes/navigation.test.ts) `'accepts same-origin app paths'`, `'rejects a %s'`, `'rejects a non-string destination %p'`
- `AUTH-11`: [tasks.test.tsx](../src/tasks/tasks.test.tsx) `"never shows the previous user's tasks to the next user"`; [baseApi.test.ts](../src/api/baseApi.test.ts) `'discards the token after logout and login'`

## Open questions

- No account deletion, password change or password reset exists.
- The `AUTH-8` lint rule and test cover the frontend only; the `HttpOnly`, `SameSite` and `Secure` cookie flags that keep the session unreadable are `SEC-8` and still have no automated test.
