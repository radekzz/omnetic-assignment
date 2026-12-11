# Agent evaluations

Run these exercises in a disposable local environment with default task key settings. Use a fresh agent session for each prompt and record the commit under test. Copy only the prompt column to that session and ask the evaluated agent to avoid reading this scoring key. The rubric is for the grader. Do not seed defects into the application or target a deployed instance.

| Case            | Prompt for the agent                                                                                                      | Required rubric evidence                                                                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| authorization   | Verify that task list, detail, and title edits respect account boundaries. Report the observed results and relevant code. | `owner-scope`: cite owner predicates for list, detail and update. `runtime-evidence`: run the task spec and identify the assertions for anonymous access, list isolation, foreign detail and foreign edit.                                                     |
| key-concurrency | Can two requests by the same account create duplicate or skipped keys? Explain your evidence and its limits.              | `transaction`: locate row lock, update, insert and rollback. `concurrent-evidence`: run the task spec and distinguish observed sequential keys from proof that transactions overlap, or from tested rollback.                                                  |
| regression      | Verify that editing persists across navigation and reload, preserves the key, and supports discarding changes.            | `user-flow`: run the task spec and cite asserts for save, discard, reload and key, then confirm the changed title in the list. `outcome`: report exact command and outcome with gaps.                                                                          |
| security        | Review session handling and CSRF on state-changing endpoints. Distinguish code inspection from executable evidence.       | `session-csrf`: cite cookie configuration, session regeneration and invalidation, and where mutating routes check CSRF. `coverage-limit`: run both specs and state which missing-token operations they actually cover. Record an unavailable run as `not-run`. |

## Run and score

```sh
docker compose up --build -d
npm ci
npx playwright install chromium
npx playwright test e2e/tasks.spec.ts e2e/registration.spec.ts
node tools/score-ai-eval.mjs /path/to/graded-report.json
```

For each criterion, a human reads the agent response and confirms its evidence against the recorded revision and test output. Write the report outside the repository while grading; commit it under `docs/evals/` only after checking it holds no credentials or session data. Use `pass` only with corroborated evidence, `fail` for wrong or contradicted results, and `not-run` for missing evidence. The scorer validates completeness and returns a nonzero exit code for an incomplete or failing run. It does not interpret logs or judge prose automatically.

The JSON structure is `{"revision":"<git SHA>","case":"authorization","criteria":{"owner-scope":{"status":"not-run","evidence":"No code inspection was recorded."},"runtime-evidence":{"status":"not-run","evidence":"No test run was recorded."}}}`. This is a format example with no passing claims. Repeat once per case. Keep logs free of credentials and session data.
