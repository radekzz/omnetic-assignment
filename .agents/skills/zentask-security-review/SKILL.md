---
name: zentask-security-review
description: Perform a focused defensive review of Zentask changes affecting authorization, sessions, CSRF, data integrity, or secrets.
---

Read the relevant boundaries in [architecture.md](../../../architecture.md), the diff, and its executable checks. Trace each affected endpoint from session identity and input handling to its owner-scoped query and response. Check CSRF before mutation and inspect task key allocation, rollback, and immutability when persistence changes.

Report actionable findings with severity, path and line, affected invariant, and the acceptance check that would confirm a fix. Use source inspection and existing local regression coverage. Keep the review read-only and avoid credential or user data exposure.

This is a focused security pass. It runs as part of the independent review process in [AGENTS.md](../../../AGENTS.md).
