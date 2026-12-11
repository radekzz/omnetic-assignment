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

The worker uses the client's default model unless `--worker-model` is given; the reviewer defaults to `sonnet` (`--reviewer-model opus` for risky work). Which process a change gets depends on its risk, as set out in AGENTS.md under "Choose the process by risk": small changes need only the checks and a self-review, normal ones one cheap independent review, and only authentication, CSRF, ownership, SQL, transactions or contract changes get the full loop.

## Orchestration checks (2026-12-11)

Run from the repository root at revisions `882bf26` to `2a628b8`. Evidence files stayed outside the repository.

| Check                              | Command                                                                                                                                           | Result                                                                                                                                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Claude Code version                | `claude --version`                                                                                                                                | 2.1.263                                                                                                                                                                                                            |
| Launch reviewer by name, read-only | `claude -p --agent zentask-reviewer --allowedTools "Read Glob Grep Write Bash" "<probe: list your tools, try to create a file, quote AGENTS.md>"` | Pass. The session had only Read, Glob and Grep even though Write and Bash were allowed on the command line. The probe file was not created. Model `claude-opus-5`, 4 turns.                                        |
| Launch QA by name                  | `claude -p --agent zentask-qa --allowedTools "Read,Glob,Grep,Bash(git rev-parse:*),Write" < probe`                                                | Pass. Tools were Read, Glob, Grep and Bash; no Write or Edit. `git rev-parse` ran. QA's Bash is limited by permissions, not by the profile.                                                                        |
| Skill discovery (Claude Code)      | `claude -p "<prompt: list the project skills and agents you can see>"`                                                                            | Pass. All five `zentask-*` skills and the three agents were listed.                                                                                                                                                |
| Codex version                      | `codex --version`                                                                                                                                 | codex-cli 0.156.1                                                                                                                                                                                                  |
| Skill discovery (Codex)            | `codex debug prompt-input "probe"`                                                                                                                | Pass. All five `zentask-*` skills appear in the assembled prompt, and AGENTS.md is loaded.                                                                                                                         |
| Launch Codex roles by name         | `codex debug prompt-input`, then `codex exec -s read-only "<spawn zentask_reviewer>"`                                                             | **Not verified.** The `zentask_*` role names do not appear in the assembled prompt, and no `codex exec` run completed in this environment. The reviewer's read-only sandbox is therefore also unverified on Codex. |
| Worker → tester loop, checks only  | `npm run agent:loop -- --task <file> --checks "npm run lint" --checks "npm run typecheck" --dry-run`                                              | Pass. Both checks ran and passed, the agents were skipped, exit 0.                                                                                                                                                 |
| Full loop on a real task           | `npm run agent:loop -- --task docs/workflow-example/task.md`                                                                                      | Ran 3 iterations in 51 min and escalated; see [Reproducible workflow example](#reproducible-workflow-example).                                                                                                     |

## Reproducible workflow example

One real run of spec → implementation → independent review → QA → fix → final verification, on 2026-12-11 from base `2a628b8`.

1. **Spec.** Requirement `AUTH-8` in [specs/authentication.md](../specs/authentication.md) was listed as "no automated test". The lead wrote [docs/workflow-example/task.md](workflow-example/task.md) with four acceptance criteria and a scope limit.
2. **Loop.** `npm run agent:loop -- --task docs/workflow-example/task.md` (Claude Code 2.1.263, default model, 3 iterations max):

| Iteration | Worker (`zentask-implementer`)                                                                                                                | Checks run by the script                    | Reviewer (`zentask-reviewer`, fresh, read-only)                                                                                                                                                                                                                  |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1         | ESLint `no-restricted-globals`/`no-restricted-properties` override for `src/`, runtime Jest test `src/auth/webStorage.test.tsx`, spec updates | lint, typecheck, Jest pass; **format fail** | request-changes: 1 blocker (format), 2 major (a claim in traceability contradicted the failing check; unrelated files in the diff), 4 minor (destructuring bypass, no proof the rule fires, cookie wording, broken links)                                        |
| 2         | Fixed the format and wording, added `no-restricted-syntax` for computed access, mutation-checked its own test                                 | all 4 pass                                  | request-changes: 1 major, 3 minor. The major was that the uncommitted tree mixed two slices: the lead's eval records (`docs/evals/`, `docs/ai-evals.md`) were sitting in the same working tree. Fix proposed by the reviewer: stage the AUTH-8 files separately. |
| 3         | Added a 149-line Jest test of the ESLint config and edited README and architecture.md, then the client call ended with an error               | format **fail**                             | not run: the reviewer call ended with an error                                                                                                                                                                                                                   |

Outcome: `escalate: not approved within the iteration limit`, exit 1. All prompts, outputs and verdicts were kept under `.agent-loop/` (git-ignored, not committed).

3. **Lead decision on the escalation.** The remaining major came from the lead's own concurrent work, not from the change, so it was resolved the way the reviewer proposed: separate commits. Iteration 3 was never reviewed and grew the scope, so the lead restored the exact tracked diff the iteration-2 reviewer saw (taken from `iteration-2/review.prompt.md`; the runtime test file was unchanged since then) and dropped the iteration-3 additions. The lead fixed two iteration-2 minors (an overstated coverage sentence in the spec, a too-broad `.prettierignore` entry) and accepted one: there is no automated test that the lint rules themselves still fire.
4. **QA by the lead.** lint, format, typecheck pass; Jest 7 suites, 69 tests. A probe file with `localStorage`, `window.sessionStorage` and `document.cookie` produced 3 `AUTH-8` lint errors. Injecting `sessionStorage.setItem` into `src/auth/session.ts` made the new runtime test fail; the file was restored.
5. **Result.** Commit `4a666cb`. The final independent review of the whole revision is recorded in [Final independent review](#final-independent-review-bf2edb6).

What the run taught, and what was changed because of it:

- A client error message came back as the worker's "answer" and the loop carried on. `scripts/agent-loop.mjs` now stops with `escalate: the worker call failed` when the client reports an error (checked with a fake `claude` that returns `is_error`).
- Running the loop in a working tree that holds other uncommitted work makes the reviewer, correctly, flag scope. Run it on a clean tree or in a separate worktree.
- Each fix iteration tended to add more code. The iteration limit and the human decision at escalation are what kept the change small.

## Later loop runs

Both ran on a clean working tree, each from a committed task spec, and were approved in the first iteration:

| Task spec                                                                                              | Checks run by the script                                                            | Result                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [lint-guard-task.md](workflow-example/lint-guard-task.md): test the AUTH-8 rules                       | lint, format, typecheck, Jest                                                       | 25 min. Approved with 4 minors and 1 nit. The lead removed one rule block and confirmed the new test fails, fixed an outdated manual step in testing.md, and committed `1fe4876`.                                                                |
| [ui-components-task.md](workflow-example/ui-components-task.md): `TASK-16`, own Button, Card, Checkbox | lint, format, typecheck, Jest, Playwright desktop and mobile, `npm run test:visual` | 32 min. Approved with 3 minors and 4 nits; no baseline image changed. The lead fixed one overstated spec sentence, a README row and a code comment, accepted two styling minors (back-button font weight, hover state), and committed `2e5ea69`. |

## Final independent review (`bf2edb6`)

A fresh read-only reviewer subagent (Claude Code, `reviewer` agent type) reviewed the whole revision with the assignment summary, AGENTS.md and the focus areas, but not the lead's conclusions. It ran: lint, typecheck, format, Jest (7 suites, 69 tests), `api:lint`, `api:check`, PHPUnit (99 tests, 3121 assertions), PHPStan, the contract suite (11 passed), desktop and mobile Playwright (11 passed, 2 skipped), and an ESLint stdin probe for `AUTH-8`. It did not run `test:visual`, `build` or a fresh-clone start.

Verdict: request-changes, with 1 major, 7 minor and 6 nits. How each was handled:

| Finding                                                                                                                                                              | Handling                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Major: this file pointed to a final review record that did not exist                                                                                                 | This section.                                                                                                                                                                                          |
| Agent loop sent only the names of new files to the reviewer                                                                                                          | Fixed: new files are included as diffs (names read with `git ls-files -z` and passed to `git` without a shell). Checked with a fake `claude`: the content of a new file appears in `review.prompt.md`. |
| A verdict quoted inside the review text counted as approval                                                                                                          | Fixed: only the last non-empty line counts. Checked with a fake reviewer that quotes `VERDICT: approve` and ends with `request-changes`: outcome escalate. A plain trailing `approve` is accepted.     |
| Worker allowed any `npx` command                                                                                                                                     | Narrowed to `npx eslint`, `prettier`, `tsc`, `jest` and `playwright test`.                                                                                                                             |
| `--max-iterations 0` or a non-number gave a misleading outcome                                                                                                       | Fixed: exits 2 with a message.                                                                                                                                                                         |
| Diff silently cut at 200,000 characters                                                                                                                              | Fixed: a truncation marker tells the reviewer to read the files.                                                                                                                                       |
| Optimistic update "only detects the first load, not a refetch" (`src/api/zentaskApi.ts`)                                                                             | Not a defect: in RTK Query selector results `isLoading` is `status === 'pending'` (`@reduxjs/toolkit/src/query/core/apiState.ts`), which includes refetches. A comment now says so.                    |
| Eval records did not say which model answered each case                                                                                                              | Fixed in [evals/README.md](evals/README.md): the main model was `claude-opus-5[1m]` in all four runs.                                                                                                  |
| Nits: malformed table in traceability, CI trigger wording in README, revision range and a historical `api:check` row here, template `repository.url` in package.json | Fixed.                                                                                                                                                                                                 |
| Nit: `.claude/skills` symlinks become text files on Windows without `core.symlinks`                                                                                  | Accepted; Codex reads `.agents/skills` directly.                                                                                                                                                       |

After the fixes the lead ran, against the running Compose stack: lint, format, typecheck, build, `api:lint` and `api:check` pass; Jest 7 suites, 69 tests; PHPUnit 99 tests, 3121 assertions; PHPStan no errors; Playwright contract, desktop and mobile 22 passed, 2 skipped. The pixel comparison runs in CI.

A second fresh read-only reviewer checked the fixes (including fake-`claude` runs of the loop and the RTK Query source) and approved, with one minor (new files with non-ASCII names were not read; fixed with `git ls-files -z` and rechecked) and two nits (an unverifiable cost figure, removed; POSIX-shell assumption, removed later by calling `git` without a shell).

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
| `npm run api:check`                                                                              | not passing at that time, until the generated client was committed (by design); passes now                     |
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
