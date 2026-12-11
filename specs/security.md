# Security

## Context

The API uses cookie sessions, so it must defend against CSRF, session fixation, credential guessing and cross-user access. Security is implemented in six small classes in `backend/src/Security` instead of Symfony Security ([ADR 0005](../docs/adr/0005-backend-layers-and-security.md)).

## Requirements

| ID       | Requirement                                                                                                                                                                                                                                                              | Source                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `SEC-1`  | Every `POST`, `PUT`, `PATCH` and `DELETE` under `/api/` requires the session's CSRF token in `X-CSRF-Token`, compared with `hash_equals` before authentication and before any controller runs. Failure: `403 csrf_invalid`.                                              | Assignment: "CSRF protection is a bonus"; ADR 0005                         |
| `SEC-2`  | `GET /api/auth/csrf` returns a 64-hex-character random token, stable within a session. Sign-in and registration discard it, so a new token is issued for the new session.                                                                                                | ADR 0005                                                                   |
| `SEC-3`  | Sign-in and registration migrate the session id. Logout invalidates the session.                                                                                                                                                                                         | ADR 0005 (session fixation)                                                |
| `SEC-4`  | Every task query is parametrized and filtered by the owner (`user_id = ?`). Access to a foreign task is indistinguishable from a missing one (`404`).                                                                                                                    | Assignment: "a user can only ever see or touch their own todos"; AGENTS.md |
| `SEC-5`  | Sign-in is limited to `LOGIN_RATE_LIMIT` (5) attempts per lowercased username and client IP per 15 minutes; a success resets it. Sign-in and registration together are limited to `AUTH_IP_RATE_LIMIT` (100) per IP. Excess: `429 too_many_attempts` with `Retry-After`. | Engineering decision, ADR 0005                                             |
| `SEC-6`  | The client IP is `REMOTE_ADDR`. `X-Forwarded-For` is honoured only from `TRUSTED_PROXIES`.                                                                                                                                                                               | ADR 0005                                                                   |
| `SEC-7`  | Passwords are hashed with bcrypt (cost 13). Unknown usernames verify a dummy hash so response time does not reveal whether an account exists.                                                                                                                            | Engineering decision                                                       |
| `SEC-8`  | The session cookie `zentask_session` is `HttpOnly`, `SameSite=Lax` and `Secure` when the request is HTTPS.                                                                                                                                                               | Assignment: "Auth is cookie-based … No tokens in `localStorage`"           |
| `SEC-9`  | The frontend keeps the CSRF token and the user only in memory. It fetches the token once, attaches it to mutations only, retries once on `csrf_invalid`, and drops it after login and logout.                                                                            | Engineering decision, ADR 0003                                             |
| `SEC-10` | All `/api/` responses carry `X-Content-Type-Options: nosniff`. Swagger UI is served with a CSP (`default-src 'self'`, no inline scripts).                                                                                                                                | Engineering decision                                                       |
| `SEC-11` | Input is validated server-side: unknown fields, invalid UTF-8 and NUL characters are rejected. Errors never expose internals (`500 internal_error`).                                                                                                                     | Engineering decision                                                       |
| `SEC-12` | Compose publishes the API on `127.0.0.1` only and does not publish the database port.                                                                                                                                                                                    | Engineering decision                                                       |

## Acceptance criteria

- `SEC-1`: A mutation without the header, with a forged token, or with the anonymous token after sign-in returns `403` and changes nothing. An anonymous `POST /api/todos` with no token returns `403`, not `401`.
- `SEC-5`: The sixth wrong password for one username from one IP within 15 minutes returns `429` with an integer `Retry-After`. Another username from the same IP is unaffected until the per-IP limit.
- `SEC-6`: Without `TRUSTED_PROXIES`, changing `X-Forwarded-For` does not reset the limit.

## Technical constraints

- Limiter state lives in the Symfony filesystem cache with a `flock` lock: single instance only.
- Compose raises `AUTH_IP_RATE_LIMIT` to 1000 for local development and e2e, because all browser traffic arrives from one proxy IP.
- bcrypt cost must stay 13 outside tests to match the dummy hash (`password_hash_cost`).

## Invariants

- No route mutates state without passing `CsrfSubscriber`.
- Ownership is enforced in SQL, never only in PHP after loading a row.

## Edge cases

- Targeted lockout: an attacker who knows a username can block its sign-in from the attacker's IP, or everywhere behind an unlisted proxy (accepted risk, ADR 0005).
- Logout without a session still requires a valid CSRF token.

## Implementation

- `SEC-1`, `SEC-2`: [CsrfSubscriber](../backend/src/Security/CsrfSubscriber.php), [CsrfTokenManager](../backend/src/Security/CsrfTokenManager.php)
- `SEC-3`: [SessionAuth](../backend/src/Security/SessionAuth.php)
- `SEC-4`: [TodoRepository](../backend/src/Repository/TodoRepository.php), [TodoService](../backend/src/Service/TodoService.php), [AuthenticatedUserResolver](../backend/src/Security/AuthenticatedUserResolver.php)
- `SEC-5`, `SEC-6`: [AuthThrottle](../backend/src/Security/AuthThrottle.php), [framework.yaml](../backend/config/packages/framework.yaml)
- `SEC-7`: [AccountService](../backend/src/Service/AccountService.php), [services.yaml](../backend/config/services.yaml)
- `SEC-8`: [framework.yaml](../backend/config/packages/framework.yaml)
- `SEC-9`: [baseApi.ts](../src/api/baseApi.ts)
- `SEC-10`: [SecurityHeadersSubscriber](../backend/src/Http/SecurityHeadersSubscriber.php), [DocsController](../backend/src/Controller/DocsController.php)
- `SEC-11`: [src/Dto](../backend/src/Dto/TodoFields.php), [ApiExceptionSubscriber](../backend/src/Http/ApiExceptionSubscriber.php)
- `SEC-12`: [compose.yaml](../compose.yaml)

## Tests

- `SEC-1`: [CsrfTest](../backend/tests/Functional/CsrfTest.php) `testAnonymousAuthMutationsRequireTheToken`, `testCsrfIsCheckedBeforeAuthentication`, `testSignedInMutationsRequireTheToken`; [api.contract.spec.ts](../e2e/contract/api.contract.spec.ts) `'every mutation rejects a missing, forged, or stale CSRF token with 403'`
- `SEC-2`: CsrfTest `testLoginRotatesTheToken`, `testRegistrationRotatesTheToken`, `testTokenIsStablePerSession`
- `SEC-3`: [AuthTest](../backend/tests/Functional/AuthTest.php) `testLoginRotatesTheSessionAndReturnsTheUser`, `testLogoutInvalidatesTheSession`
- `SEC-4`: [TodoIsolationTest](../backend/tests/Functional/TodoIsolationTest.php) `testAnotherUserCannotReadChangeOrDeleteATask`, `testMalformedIdsAreNotFound`; [tasks.spec.ts](../e2e/tasks.spec.ts) `'creates and persists tasks with isolated, sequential keys'`
- `SEC-5`: [LoginRateLimitTest](../backend/tests/Functional/LoginRateLimitTest.php) `testTooManyAttemptsAreRejectedWithRetryAfter`, `testSuccessfulLoginResetsTheLimit`, `testOtherUsernamesAreNotAffected`, `testPerIpLimitStopsPasswordSprayingAcrossUsernames`, `testRegistrationIsLimitedPerIp`; contract `'login: invalid credentials, then 429 with Retry-After'`
- `SEC-6`: LoginRateLimitTest `testForwardedForIsIgnoredWithoutTrustedProxies`
- `SEC-7`: AuthTest `testRegistrationSignsInAndRestoresTheSession` (hash verified). Timing equalisation: no automated test.
- `SEC-8`: No automated test. Verified by review of `framework.yaml`.
- `SEC-9`: [baseApi.test.ts](../src/api/baseApi.test.ts) `'CSRF handling'` group, e.g. `'fetches the token once and attaches it to every mutation'`, `'does not send the token with GET requests'`, `'retries a csrf_invalid failure exactly once'`, `'discards the token after logout and login'`; that neither the token nor the user leaves memory is also covered by the `AUTH-8` lint rules in [.eslintrc.json](../.eslintrc.json) and [webStorage.test.tsx](../src/auth/webStorage.test.tsx)
- `SEC-10`: [ErrorHandlingAndDocsTest](../backend/tests/Functional/ErrorHandlingAndDocsTest.php) `testSwaggerUiIsServedWithAContentSecurityPolicy`; `nosniff` on error responses asserted by `assertError` in [ApiTestCase](../backend/tests/Functional/ApiTestCase.php). No test asserts it on successful JSON responses.
- `SEC-11`: [TodoCrudTest](../backend/tests/Functional/TodoCrudTest.php) `testNulCharactersAreRejected`, `testInvalidUtf8IsRejected`, `testInvalidCreationIsRejected`; AuthTest `testCsrfAndMeDoNotOpenADatabaseConnection`
- `SEC-12`: No automated test. Verified by review of `compose.yaml`.

## Open questions

- Multi-instance deployment needs shared limiter and session storage (Redis or the database).
- CAPTCHA, progressive delays or owner notification against targeted lockout are out of scope.
- The `Secure` cookie flag depends on the request scheme; behind TLS termination `TRUSTED_PROXIES` must be set so `X-Forwarded-Proto` is honoured.
