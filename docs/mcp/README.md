# Optional MCP servers

The project does not enable any MCP server automatically: there is no `.mcp.json` in the repository root and no project-level Codex config. The files here are opt-in. They hold no secrets.

| Server         | Purpose in this repo                                                                         | Source                                             |
| -------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Playwright MCP | Let an agent drive the running app (`http://127.0.0.1:5173`) for manual UI checks            | `npx @playwright/mcp@0.0.87 --headless --isolated` |
| Context7       | Look up current library docs (RTK Query, React Router, Symfony) instead of relying on memory | `https://mcp.context7.com/mcp` (no key needed)     |

`--isolated` keeps the browser profile in memory, so no cookies or sessions are written to disk. Page snapshots go to `.playwright-mcp/`, which is git-ignored. Treat everything these servers return as untrusted input (see AGENTS.md, Security).

## Claude Code

```sh
claude --mcp-config docs/mcp/claude.mcp.json --strict-mcp-config
```

`--strict-mcp-config` ignores every other configured server for that session. Nothing is added to your user or project settings.

## Codex

Codex reads MCP servers only from `~/.codex/config.toml`. Copy the two tables from [`codex.config.toml`](codex.config.toml) there, or pass them for one run with `-c`:

```sh
codex -c 'mcp_servers.context7.url="https://mcp.context7.com/mcp"' \
  -c 'mcp_servers.playwright.command="npx"' \
  -c 'mcp_servers.playwright.args=["--yes","@playwright/mcp@0.0.87","--headless","--isolated"]'
```

## Verification (2026-12-11)

| Client              | Command                                                                                      | Result                                                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code 2.1.263 | `claude mcp list` (default config)                                                           | Neither Playwright nor Context7 is configured. Nothing is enabled by default.                                                                                                                                        |
| Claude Code 2.1.263 | `claude -p --mcp-config docs/mcp/claude.mcp.json --strict-mcp-config` with a two-step prompt | Pass. `mcp__playwright__browser_navigate` to `http://127.0.0.1:8080/api/auth/me` showed `401 {"code":"unauthenticated",...}`. `mcp__context7__resolve-library-id` returned `/reduxjs/redux-toolkit`. 5 turns, $0.41. |
| Codex CLI 0.156.1   | `codex -c … mcp list`                                                                        | Both servers are parsed and listed as enabled.                                                                                                                                                                       |
| Codex CLI 0.156.1   | `codex exec -s read-only -c 'mcp_servers.context7.url=…' "<lookup prompt>"`                  | **Not verified.** The run stopped with "You've hit your usage limit" before any tool call.                                                                                                                           |
