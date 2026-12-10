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
