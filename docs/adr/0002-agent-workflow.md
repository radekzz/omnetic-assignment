# ADR 0002: Separate implementation, review, and QA

Status: Accepted

## Context

Zentask is built in small vertical slices. The previous workflow required review and running the application but provided no shared role handoff or limit on review iterations.

## Decision

Use AGENTS.md as shared policy and three scoped skills for implementation, QA, and defensive security checks. Define project roles for Codex and Claude Code. The lead mediates at most two fix-and-review cycles and owns publication. Verification is scaled to risk (AGENTS.md, "Choose the process by risk"): small changes get the checks and a self-review, normal changes one independent review on a cheaper model, and authentication, CSRF, ownership, SQL, transaction or contract changes the full independent review or `npm run agent:loop`. This keeps everyday work cheap and spends review effort where a defect costs most. Keep the existing Playwright runner, treat MCPs as opt-in developer aids, and grade agent responses with a human-reviewed rubric.

## Consequences

The workflow adds no application service or dependency. Independence depends on actual delegation and is reported as evidence. When an approved review tool or critical check is missing, the lead records and escalates the gap. A passing test suite does not establish a passing agent evaluation.
