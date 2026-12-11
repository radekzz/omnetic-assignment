# ADR 0005: Backend layers, custom session security, and sign-in throttling

**Status:** Accepted.

## Context

The first backend had two controllers that parsed JSON, checked the session and CSRF token, validated input, ran SQL, and managed the key-allocation transaction inline. Each task action repeated the session and CSRF checks. Lengths were measured in bytes, so 150 Czech characters could fail a 200-character limit. Sign-in had no throttling.

## Decision

**Layers.** `src/Controller` maps HTTP to calls, `src/Dto` validates request bodies with explicit rules that mirror `openapi.yaml`, `src/Service` owns business rules and transactions, and `src/Repository` holds all SQL as parametrized, owner-scoped PDO statements. `ApiException` plus one exception subscriber render every error as `{code, message, errors?}`. PDO stays: the schema is two tables, the critical part is a hand-written locking transaction, and an ORM would add mapping without removing that SQL.

**Security without Symfony Security.** The firewall, user provider, and JSON-login authenticator were evaluated. The app has one authentication mechanism, one authorization rule (owner predicates that must stay in SQL), and a header-based CSRF scheme. Matching the existing contract (JSON error bodies, 401 for anonymous calls, CSRF checked before authentication on every mutation including logout, session migration with token rotation, timing equalisation for unknown usernames) would mean overriding most framework defaults. The project keeps six small classes in `src/Security` instead:

- `CsrfSubscriber` checks `X-CSRF-Token` with `hash_equals` on every unsafe method under `/api`, before controllers run, so no action can forget it.
- `AuthenticatedUserResolver` injects `AuthenticatedUser` into controller actions and answers `401` when the session has no user. The duplicated per-action session checks are gone.
- `SessionAuth` migrates the session id and drops the CSRF token on sign-in, and invalidates the session on sign-out.

Migrating would pay off with roles and voters, several authenticators (OAuth, API tokens), or remember-me.

**Throttling.** Symfony RateLimiter with sliding windows over 15 minutes:

- 5 sign-in attempts per lowercased username and client IP (`LOGIN_RATE_LIMIT`). The attempt is consumed before the password is checked, and a successful sign-in resets it.
- 100 sign-in and registration attempts per client IP (`AUTH_IP_RATE_LIMIT`). This limits password spraying across usernames and bcrypt CPU load.
- Exceeding either limit returns `429 too_many_attempts` with `Retry-After`. A flock lock makes the read-modify-write of the limiter state atomic.
- The client IP comes from `REMOTE_ADDR`. `X-Forwarded-For` is honoured only from proxies listed in `TRUSTED_PROXIES`.

**Usernames** are unique case-insensitively (migration 003), and sign-in looks them up with `lower(username)`. The migration refuses to run with a readable error when existing names differ only in case, so an operator renames them first.

## Consequences and accepted risks

- **Targeted lockout.** An attacker who knows a username can block that user's sign-in from the attacker's own IP only. Behind a proxy that is not listed in `TRUSTED_PROXIES`, every client shares one IP, so the attacker can block the victim everywhere for up to 15 minutes per five attempts. Deployments behind a reverse proxy must set `TRUSTED_PROXIES` to the proxy's own address. Avoid `private_ranges` where clients can also reach the API from a private network (Docker Desktop, for example), because they could then forge `X-Forwarded-For`. CAPTCHA, progressive delays, or notification of the account owner would be the next steps and are out of scope.
- **Limiter state** lives in the Symfony filesystem cache of a single API container. It is lost on container recreation and not shared between instances. A multi-instance deployment needs Redis or the database as limiter storage.
- **Local dev and e2e.** Compose raises `AUTH_IP_RATE_LIMIT` to 1000, because all browser traffic reaches the API from one IP through the Vite proxy.
- **Database dependency.** `/api/auth/csrf`, `/api/auth/me`, and `/api/auth/logout` do not open a database connection. Their tests run with an unreachable database.
