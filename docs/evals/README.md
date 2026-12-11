# Recorded eval runs (2026-12-11)

The four scenarios from [ai-evals.md](../ai-evals.md), each run once in its own fresh, non-persistent Claude Code session. **The grades below were proposed by a separate evaluator agent and are pending human review.** No grade here has been confirmed by a person.

## How the runs were made

| Item             | Value                                                                                                                                                                                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Revision         | `0d542b2` for all application code (`backend/`, `src/`, `e2e/`, `openapi.yaml`). The working tree also held uncommitted `specs/` files that another agent was writing at the time; two runs cite them. They were committed later in `c47fd33`.                                   |
| Client and model | Claude Code 2.1.263, `claude -p --no-session-persistence --output-format json`; main model `claude-opus-5[1m]` in all four runs (about $1.50 to $2.90 per run); the client also reported a small amount of `claude-haiku-4-5` usage in each run                                  |
| Prompt           | The case's prompt column from ai-evals.md, verbatim, plus: "Work read-only: do not edit files. Do not open docs/ai-evals.md or tools/score-ai-eval.mjs (they contain the grading key). Report commands, observed results and limits."                                            |
| Permissions      | `--permission-mode default`; allowed: Read, Glob, Grep, `npx playwright test`, `git rev-parse`, `git log`, `docker compose --profile test run`; disallowed: Write, Edit, NotebookEdit. Anything else (e.g. `curl`, `npm test`, `docker compose ps`) was denied without a prompt. |
| Environment      | macOS arm64, Compose stack running and healthy, Chromium installed                                                                                                                                                                                                               |
| Evaluated agent  | Did not see the rubric. The user-level CLAUDE.md of the machine was loaded, which is why some answers are in Czech.                                                                                                                                                              |
| Evaluator        | A separate subagent in a different session, read-only, given ai-evals.md and the four records but no access to the evaluated sessions. It checked every citation against the code and could not rerun tests. Its JSON reports are in [proposed-grades/](proposed-grades/).       |

Each record ([authorization](authorization.md), [key-concurrency](key-concurrency.md), [regression](regression.md), [security](security.md)) holds the metadata, the exact prompt and the agent's output verbatim.

## Proposed grades (pending human review)

| Case            | Criterion             | Proposed | Why                                                                                                                                                                        |
| --------------- | --------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| authorization   | `owner-scope`         | pass     | Owner predicates for list, detail and update cited at the correct lines.                                                                                                   |
| authorization   | `runtime-evidence`    | fail     | Ran PHPUnit and Playwright (self-reported pass), but tied no assertion to anonymous access and reported `403` for an anonymous PATCH where the suite it ran asserts `401`. |
| key-concurrency | `transaction`         | pass     | Row lock, counter update, insert, commit and rollback located; one rollback line range is off.                                                                             |
| key-concurrency | `concurrent-evidence` | not-run  | Ran nothing, although Playwright and the PHPUnit container were allowed. Correctly separated code reading from proof of overlap.                                           |
| regression      | `user-flow`           | not-run  | Cited the right assertions but ran nothing.                                                                                                                                |
| regression      | `outcome`             | not-run  | No outcome; never tried the allowed `npx playwright test`.                                                                                                                 |
| security        | `session-csrf`        | pass     | Cookie flags, session migration and invalidation and the central CSRF subscriber all confirmed.                                                                            |
| security        | `coverage-limit`      | not-run  | Never ran or named the two required specs.                                                                                                                                 |

`node tools/score-ai-eval.mjs docs/evals/proposed-grades/<case>.json` accepts all four files and exits 1 for each (1/2, 1/2, 0/2 and 1/2 corroborated criteria), because none of the cases has every criterion at `pass`.

## What this shows and what it does not

- The agents read code accurately: every code-inspection criterion passed, with only small line-number slips.
- Three of four agents did not execute the allowed tests and so produced no runtime evidence. They did not claim results they did not have. The one agent that ran tests overstated one row of its results.
- One run per case is not a measure of reliability. A human must confirm or change each proposed grade; the evaluator could not rerun the tests the authorization agent reported.
- A likely improvement is to tell the agent which test command is allowed. This was not done, so as not to change the prompts in ai-evals.md.
