# ADR 0004: openapi.yaml is the single API contract

**Status:** Accepted.

## Context

`openapi.yaml` existed but had no operation IDs, no error schemas, and was maintained next to hand-written TypeScript types and requests. Nothing detected drift between the spec, the PHP implementation, and the client.

## Decision

- The repository root `openapi.yaml` (OpenAPI 3.1) is the only API description. Every operation has an `operationId`, tag, named request and response schemas, the shared `Error`/`ValidationError` schemas with a machine-readable `code`, and documented status codes including `500`.
- Session cookie and CSRF are modelled as two `apiKey` security schemes (`sessionCookie`, `csrfToken`). This documents the header on every mutation without making it a per-endpoint argument of the generated client. The base query attaches the header centrally. The codegen config also filters an `X-CSRF-Token` header parameter defensively.
- `@rtk-query/codegen-openapi` generates `src/api/generated/zentaskApi.ts` (types, endpoints, hooks) through `npm run api:generate`. The script adds a do-not-edit banner and formats the file with the repository Prettier config, so the output is byte-for-byte reproducible. The file is committed. `npm run api:check` regenerates it and fails when Git sees a difference.
- `npm run api:lint` runs Redocly's recommended rules. One warning is ignored on purpose: `GET /api/auth/csrf` has no 4xx response.
- The backend serves the same file at `/api/openapi.yaml` and Swagger UI at `/api/docs` (same origin as the API, assets from the `swagger-api/swagger-ui` Composer package, strict CSP). `npm run api:docs` renders static Redoc HTML into `docs/api/` (ignored by Git).
- `npm run api:contract:test` runs Playwright requests against the real API and validates status, headers, and bodies against the spec with Ajv (JSON Schema 2020-12). It fails when a documented operation is not exercised.

## Alternatives considered

- **Generating the spec from PHP attributes (NelmioApiDocBundle)** would make PHP the source and the YAML an artifact. The project already had a reviewed YAML contract, and a contract-first file is easier to review in a pull request.
- **openapi-typescript + a hand-written client** would generate types only and keep the request layer manual.

## Consequences

Changing the API is a three-step change: edit `openapi.yaml`, regenerate, then implement the backend and adjust `src/api/zentaskApi.ts` if caching is affected. CI fails if any step is skipped. Contract tests cover reachable statuses; `500` and the key-range `409` are covered by PHPUnit instead because they cannot be triggered over HTTP without reconfiguring the server.
