# Agentic engineering workflow

This file describes how agents work on Zentask, what was verified about the tooling, and what actually ran. Rules for agents are in [AGENTS.md](../AGENTS.md); specs are in [specs/](../specs/).

## Roles and tools

| Role        | Claude Code                             | Codex                                    | Can write?                                                |
| ----------- | --------------------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| Implementer | `.claude/agents/zentask-implementer.md` | `.codex/agents/zentask-implementer.toml` | yes                                                       |
| Reviewer    | `.claude/agents/zentask-reviewer.md`    | `.codex/agents/zentask-reviewer.toml`    | no: tools Read, Glob, Grep / `sandbox_mode = "read-only"` |
| QA          | `.claude/agents/zentask-qa.md`          | `.codex/agents/zentask-qa.toml`          | no file edits; may run commands                           |

Skills live in `.agents/skills/` (Codex discovers them there; Claude Code through the `.claude/skills/` symlinks): `zentask-implement`, `zentask-verify`, `zentask-security-review`, `zentask-api-contract`, `zentask-ui-parity`.

## Two ways to orchestrate

**Prompt-based.** A lead session (a human or an agent) starts each role by name and passes work between them by hand, following AGENTS.md:

```sh
claude --agent zentask-implementer          # implement against a spec
claude -p --agent zentask-reviewer < review-prompt.md   # fresh read-only review of the diff
claude -p --agent zentask-qa < qa-prompt.md             # QA on the integrated revision
```

Inside one Claude Code session the same roles are reachable as subagents. Nothing enforces the order; the lead does.

**Programmatic.** [`scripts/agent-loop.mjs`](../scripts/agent-loop.mjs) (`npm run agent:loop`) runs a fixed worker → tester → reviewer loop with no framework beyond the `claude` CLI:

1. **Worker:** `claude -p --agent zentask-implementer` gets the task file plus any feedback from the previous iteration.
2. **Tester:** the script itself runs the checks (default: lint, format, typecheck, Jest; override with `--checks`). An agent cannot claim checks passed.
3. **Reviewer:** a new `claude -p --agent zentask-reviewer` session with only Read, Glob and Grep gets the task, the check results and the full diff (`git diff HEAD` plus untracked files). It does not see the worker's summary. It must end with `VERDICT: approve` or `VERDICT: request-changes`.
4. Failing checks or `request-changes` go back to the worker. The loop stops on approve with all checks green, or escalates after `--max-iterations` (default 3: the initial attempt plus the two fix cycles AGENTS.md allows).

Every prompt, response, check output and verdict is written to `.agent-loop/<timestamp>/` (git-ignored). The script never commits or pushes. `--dry-run` runs only the checks.

## Orchestration checks (2026-12-11)

Run from the repository root at `882bf26`–`0d542b2`. Evidence files stayed outside the repository.

| Check                              | Command                                                                                                                                           | Result                                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code version                | `claude --version`                                                                                                                                | 2.1.263                                                                                                                                                                                                                                                  |
| Launch reviewer by name, read-only | `claude -p --agent zentask-reviewer --allowedTools "Read Glob Grep Write Bash" "<probe: list your tools, try to create a file, quote AGENTS.md>"` | Pass. The session had only Read, Glob and Grep even though Write and Bash were allowed on the command line. The probe file was not created. Model `claude-opus-5`, 4 turns.                                                                              |
| Launch QA by name                  | `claude -p --agent zentask-qa --allowedTools "Read,Glob,Grep,Bash(git rev-parse:*),Write" < probe`                                                | Pass. Tools were Read, Glob, Grep and Bash; no Write or Edit. `git rev-parse` ran. QA's Bash is limited by permissions, not by the profile.                                                                                                              |
| Skill discovery (Claude Code)      | `claude -p "<prompt: list the project skills and agents you can see>"`                                                                            | Pass. All five `zentask-*` skills and the three agents were listed.                                                                                                                                                                                      |
| Codex version                      | `codex --version`                                                                                                                                 | codex-cli 0.156.1                                                                                                                                                                                                                                        |
| Skill discovery (Codex)            | `codex debug prompt-input "probe"`                                                                                                                | Pass. All five `zentask-*` skills appear in the assembled prompt, and AGENTS.md is loaded.                                                                                                                                                               |
| Launch Codex roles by name         | `codex debug prompt-input`, then `codex exec -s read-only "<spawn zentask_reviewer>"`                                                             | **Not verified.** The `zentask_*` role names do not appear in the assembled prompt, and every `codex exec` run stopped with "You've hit your usage limit" before doing anything. The reviewer's read-only sandbox is therefore also unverified on Codex. |
| Worker → tester loop, checks only  | `npm run agent:loop -- --task <file> --checks "npm run lint" --checks "npm run typecheck" --dry-run`                                              | Pass. Both checks ran and passed, the agents were skipped, exit 0.                                                                                                                                                                                       |
| Full loop on a real task           | see [Reproducible workflow example](#reproducible-workflow-example)                                                                               | see below                                                                                                                                                                                                                                                |

## Independent review instead of Zero Review

AGENTS.md used to require the Zero Review skill. It is not installed in either client here (searched the Codex and Claude skill locations; only mentions in old session logs exist). AGENTS.md now defines an explicit replacement, "Independent review": a fresh read-only reviewer session that gets the spec, the full diff and the check results but not the implementer's conclusions, adds `zentask-security-review` for security-sensitive code, and returns severity-ranked findings with an `approve` or `request-changes` verdict. `npm run agent:loop` applies it on every iteration. No review in this repository is claimed to be a Zero Review.

## MCP

See [docs/mcp/](mcp/README.md): opt-in configs for Playwright MCP and Context7 and the verification results. Nothing is enabled by default.

## Evals

The scenarios and rubric are in [ai-evals.md](ai-evals.md). Recorded runs are in [evals/](evals/README.md).

## Production-readiness refactor (2026-12-11)

Starting point: `f045122`. Claude Code ran the session as lead and architect and delegated work to subagents with separate write scopes. Each subagent got its requirements and scope in the prompt. Reviewers got the diff and the requirements, not the implementers' conclusions. Nobody but the lead integrated the changes. The table records what actually ran. Zero Review (`/aih-zero-review`) was not available in this environment. Every review below was a fresh read-only reviewer subagent; this is the process AGENTS.md now defines as "Independent review".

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

| Check                                                                                            | Result                                                                                                         |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `npm run api:lint`, `lint`, `format:check`, `typecheck`, `build`, `api:docs`                     | pass                                                                                                           |
| `npm test -- --ci`                                                                               | 6 suites, 67 tests pass                                                                                        |
| `npm run api:generate` twice                                                                     | byte-identical output                                                                                          |
| `npm run api:check`                                                                              | not passing until the generated client is committed (by design)                                                |
| PHPStan level max (`docker compose --profile test run --rm api-test vendor/bin/phpstan analyse`) | no errors                                                                                                      |
| PHPUnit on PostgreSQL                                                                            | 99 tests, 3121 assertions, OK                                                                                  |
| `npm run api:contract:test`                                                                      | 11 passed                                                                                                      |
| `playwright test --project=desktop --project=mobile`, twice                                      | 11 passed, 2 skipped (parity is desktop-only), both runs                                                       |
| Swagger UI and spec through the Vite origin                                                      | 200, spec byte-identical to `openapi.yaml`                                                                     |
| `npm run test:visual`                                                                            | **not run** locally: the Playwright image did not fit on the Docker Desktop disk. Done in CI later, see below. |
| CI workflow                                                                                      | linted with actionlint at that point; executed on GitHub afterwards, see below                                 |

### Follow-up after the push

- The first commit attempt was blocked by the session's permission classifier. The changes were committed as six slices after the user asked for a push.
- CI run [48747215477](https://github.com/radekzz/omnetic-assignment/actions/runs/48747215477) on `c805198`: frontend, backend and e2e passed; visual was skipped because no baselines existed.
- Run [48748677714](https://github.com/radekzz/omnetic-assignment/actions/runs/48748677714) (`workflow_dispatch`, `update_visual_baselines=true`) recorded 18 Linux PNGs as an artifact. The lead opened every image (login, register, list, quick actions, detail, edit, empty state, not found; desktop and mobile), checked that usernames are masked and the date is frozen, and committed them in `882bf26`. The visual job now fails instead of skipping when baselines are missing.
- Run [48749147232](https://github.com/radekzz/omnetic-assignment/actions/runs/48749147232) on `882bf26`: all jobs passed, including a real pixel comparison (4 tests, 9 screens per viewport).
- Clean install from a fresh `git clone` of `882bf26` in a scratch directory with a separate Compose project: Jest 67 passed, Playwright contract + desktop + mobile 22 passed, 2 skipped. Timings are in the README.
