# Agentic engineering workflow

## Audit baseline

The audit started at `821ac41`. Zentask had AGENTS.md, a slice-by-slice Git workflow, Jest, ESLint, Prettier, TypeScript, Vite build, and Playwright against Compose PostgreSQL. There were no tracked project skills, agent profiles, MCP settings, or CI workflows. The browser suite sent concurrent task submissions and observed sequential keys. It did not measure lock overlap, force a rollback, or verify key reuse after deletion.

The installed clients reported Codex CLI 0.137.0 and Claude Code 2.1.263. The audit used real separate sessions for architecture documentation, read-only review, and QA through the available collaboration runtime. This does not establish that either CLI loaded the new profiles.

All six role manifests passed local format and required-field validation. Codex CLI exposed all three project skills in `codex debug prompt-input`. Full profile launch through either CLI was not exercised.

Zero Review was absent from the exposed catalog and the searched local Codex and Claude skill locations. The bundled Codex `review-agent` is a distinct capability. Record the missing check explicitly and escalate an unmet gate as described in AGENTS.md.

## Run a slice

1. The lead supplies the requirement, acceptance criteria, revision or diff, and write scope. The implementer uses `zentask-implement` and hands off the diff and observed checks.
2. The reviewer independently inspects the diff, using `zentask-security-review` for relevant changes and Zero Review when available. QA uses `zentask-verify` to validate the integrated revision.
3. Give confirmed findings to the implementer. Send the updated diff and prior findings back to the reviewer and rerun affected checks. After two fix-and-review cycles, escalate unresolved findings with evidence, impact, and options. Pause publication until resolved or explicitly accepted by the user.
4. The lead records which roles and checks ran, checks the staged diff, and follows AGENTS.md for Git. If delegation is unavailable, perform and label a sequential self-review and verification.

Codex profiles live in `.codex/agents/` and skills in `.agents/skills/`. Claude Code profiles live in `.claude/agents/` and use the shared instructions via CLAUDE.md or as specified in each profile. Start from the repository root in a fresh trusted session and confirm profile discovery before delegating by name. Profiles inherit client policy. The Claude reviewer tool list limits it to file inspection. Codex roles are guided by their own instructions and subject to the parent sandbox. [Codex subagents](https://developers.openai.com/codex/subagents) · [Codex skills](https://developers.openai.com/codex/skills) · [Claude Code subagents](https://code.claude.com/docs/en/sub-agents)

## Optional MCP integrations

The existing Playwright runner is the reproducible browser gate. Playwright MCP supports interactive inspection in an isolated test browser. Context7 provides public library documentation. Neither integration is enabled by the repository. No global settings were changed.

Codex CLI accepted both server definitions through one-shot `-c` overrides and listed them as enabled for that process. Claude Code CLI exposed the documented stdio and HTTP registration syntax. That check did not launch either MCP inside Claude Code.

### Playwright MCP

QA launched the pinned package below over stdio, initialized MCP, listed tools, and navigated to the local anonymous session endpoint. The browser observed HTTP 401 and the server closed the browser successfully. Run from a scratch directory or configure an output directory to keep browser artifacts out of Git.

```sh
codex mcp add playwright -- npx --yes @playwright/mcp@0.0.86 --headless --isolated
claude mcp add --transport stdio playwright -- npx --yes @playwright/mcp@0.0.86 --headless --isolated
```

Confirm scope before registering, start a fresh session, and verify discovery and navigation to a local test URL. [Microsoft Playwright MCP](https://github.com/microsoft/playwright-mcp)

### Context7

The public Streamable HTTP endpoint completed MCP initialization and exposed `resolve-library-id` and `query-docs`. Client registration and authenticated retrieval were outside that smoke test. Use vendor OAuth or local secret configuration when required. Send only public library names and generic questions.

```sh
codex mcp add context7 --url https://mcp.context7.com/mcp
claude mcp add --transport http context7 https://mcp.context7.com/mcp
```

Confirm the server in the chosen client's MCP listing and verify a harmless public documentation lookup before relying on it. [Context7 Codex setup](https://github.com/upstash/context7/blob/master/docs/clients/codex.mdx) · [Context7 client setup](https://context7.com/docs/resources/all-clients)

## Evidence

Use the [eval prompts and grading rubric](ai-evals.md) to assess agent behavior. Distinguish application checks, scorer validation, scored agent responses, and independent review. Record the command and revision for each result. Keep unrun cases and unavailable tools visible.

During this audit, independent QA ran Jest, lint, formatting, typecheck, production build, and the two Playwright scenarios against local Compose PostgreSQL. Independent review identified rubric ambiguity and revision type coercion in the scorer. The rubric was clarified and the scorer was fixed and checked with synthetic reports. Those inputs validate the scoring tool, and no agent evaluation grade is claimed.

## Production-readiness refactor (2026-12-11)

Starting point: `f045122`. Claude Code ran the session as lead and architect and delegated work to subagents with separate write scopes. Each subagent got its requirements and scope in the prompt. Reviewers got the diff and the requirements, not the implementers' conclusions. Nobody but the lead integrated the changes. The table records what actually ran. Zero Review (`/aih-zero-review`) was not available in this environment, so every review below is a fallback manual review and does not satisfy the Zero Review gate in AGENTS.md.

| Step | Role (agent type)                                | Scope and outcome                                                                                                                                                                                                                                                                                                            |
| ---- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Architect / lead (main session)                  | Read the assignment, prototype, docs and code. Ran the baseline: Jest 1/1, lint, typecheck, Playwright 3/3. Wrote the contract first (`openapi.yaml`).                                                                                                                                                                       |
| 2    | Backend engineer (`feature`), parallel with 3    | Layered backend, central CSRF and auth, rate limiting, Unicode validation, Swagger UI, PHPUnit and PHPStan. Reported 93 tests passing, PHPStan max clean, and four spec gaps, which the lead resolved in the contract (`internal_error`, the `Cache-Control` value).                                                         |
| 3    | Frontend engineer (`feature`)                    | RTK Query, codegen, React Router, Jest suite with a fake HTTP backend. Reported 45 tests and Playwright 3/3.                                                                                                                                                                                                                 |
| 4    | Security reviewer (`general-purpose`, read-only) | Backend: no blocker, 1 major (targeted lockout and spraying), 4 minor, nits. Verified by curl and tests.                                                                                                                                                                                                                     |
| 5    | Code reviewer (`reviewer`, read-only), backend   | Approve with minors (JSON 405, DB connection on `/csrf` and `/me`, unguarded rollback). Mutation check: removing `FOR UPDATE` makes the concurrency test fail.                                                                                                                                                               |
| 6    | Code reviewer (`reviewer`, read-only), frontend  | Approve with minors (rollback by index, optimistic full edits, history duplicates, test gaps).                                                                                                                                                                                                                               |
| 7    | Backend engineer, fix cycle 1                    | Per-IP limiter, trusted proxies, JSON for all HTTP errors, case-insensitive usernames, lazy DB access, nosniff. 99 tests.                                                                                                                                                                                                    |
| 8    | Security reviewer, re-review                     | Approve. Two new minors (migration 003 on existing duplicates, `bad_request` code), fixed by the lead and verified on a scratch database.                                                                                                                                                                                    |
| 9    | Frontend engineer, fix cycle 1                   | All 10 findings fixed. Jest at 67 tests.                                                                                                                                                                                                                                                                                     |
| 10   | Code reviewer, frontend re-review                | Approve. Flagged one intermittently failing Jest test. The lead reproduced it (1 in about 10 runs, 20 in 25 with a longer timeout), confirmed the app state was correct, and replaced the slow role polling (0 failures in 20 runs).                                                                                         |
| 11   | API contract specialist (`feature`)              | `e2e/contract`: Ajv 2020 validation of real responses, 31 of 43 documented operation and status pairs exercised, the rest allowlisted with reasons. No spec mismatches found. Suggested required response headers, which the lead applied.                                                                                   |
| 12   | QA engineer (`feature`)                          | Journey, isolation, prototype parity, visual infrastructure. Found 5 parity gaps. Could not record Linux baselines (Docker Desktop disk full).                                                                                                                                                                               |
| 13   | Frontend engineer, parity fixes                  | Closed all 5 gaps; parity now asserts them exactly.                                                                                                                                                                                                                                                                          |
| 14   | Final code reviewer (`reviewer`, read-only)      | Request changes: visual regression claimed but not enforced, and `TRUSTED_PROXIES` documented but not passed by Compose. Plus minors (engines, API healthcheck, username pattern). The lead fixed them and corrected the docs. The re-check approved, noting that the missing baselines need the user's explicit acceptance. |

The lead also wrote the Playwright project layout, the CI workflow (checked with actionlint), the ADRs, and the documentation.

### Final verification by the lead

Run on the final working tree against a rebuilt Compose stack (macOS arm64 host, Docker 29.9.1, Node 24.13.0):

| Check                                                                                            | Result                                                                    |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `npm run api:lint`, `lint`, `format:check`, `typecheck`, `build`, `api:docs`                     | pass                                                                      |
| `npm test -- --ci`                                                                               | 6 suites, 67 tests pass                                                   |
| `npm run api:generate` twice                                                                     | byte-identical output                                                     |
| `npm run api:check`                                                                              | not passing until the generated client is committed (by design)           |
| PHPStan level max (`docker compose --profile test run --rm api-test vendor/bin/phpstan analyse`) | no errors                                                                 |
| PHPUnit on PostgreSQL                                                                            | 99 tests, 3121 assertions, OK                                             |
| `npm run api:contract:test`                                                                      | 11 passed                                                                 |
| `playwright test --project=desktop --project=mobile`, twice                                      | 11 passed, 2 skipped (parity is desktop-only), both runs                  |
| Swagger UI and spec through the Vite origin                                                      | 200, spec byte-identical to `openapi.yaml`                                |
| `npm run test:visual`                                                                            | **not run**: the Playwright image does not fit on the Docker Desktop disk |
| CI workflow                                                                                      | linted with actionlint, **not executed** on GitHub                        |

### Gaps and follow-ups

- No Linux pixel baselines exist yet. See the README for bootstrapping them via `workflow_dispatch`.
- Zero Review was unavailable, so independent reviews ran as fallback manual reviews.
- The first commit attempt was blocked by the session's permission classifier. The changes were committed as six slices after the user asked for a push.
