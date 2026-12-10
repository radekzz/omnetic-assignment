---
name: zentask-verify
description: Verify a Zentask slice through its actual browser, API, and database flow and report reproducible evidence for QA.
---

Read [AGENTS.md](../../../AGENTS.md) and the [test commands](../../../README.md#tests).
Record the revision, backend/browser availability, and acceptance criteria before running checks. Use disposable Compose data and the default key format for tests that assert literal keys.

Run the relevant existing tests and exercise the changed entry point. If you are being evaluated, use the prompt supplied by the operator and leave grading to the evaluator. Report exact commands, observed outcomes, and gaps. Distinguish concurrent requests from proof of overlapping database transactions. A skipped or simulated run is missing evidence.
