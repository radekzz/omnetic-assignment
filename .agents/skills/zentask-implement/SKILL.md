---
name: zentask-implement
description: Implement a scoped Zentask feature or bug fix across its real entry points and prepare an evidence-backed handoff for review.
---

Read [AGENTS.md](../../../AGENTS.md) and [architecture.md](../../../architecture.md).
Identify the smallest user-visible slice, its acceptance criteria, and the files you own. Trace the existing route and form before adding new structure.

Keep the session owner and task key server-controlled. If the API changes, update OpenAPI and cover the affected browser or integration path. Keep application changes separate from unrelated test or tooling work.

Hand off the revision or exact diff, acceptance criteria, test commands and observed results, and remaining uncertainty. Fix confirmed review findings within the review limit in AGENTS.md.
