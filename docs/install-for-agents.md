# Install for coding agents

Every route below gives the agent the same thing: a skill or instruction file that says when to use a decision model, plus an MCP server with six tools (`pick_model`, `find_use_cases`, `search_catalog`, `benchmark`, `build_request`, `ask`). The MCP server needs Node 18 or newer. `ask` makes live calls only when `OPENROUTER_API_KEY` or `SUBQ_API_KEY` is set in the server environment. Every other tool works offline.

## Claude Code plugin (skill and MCP server)

```
/plugin marketplace add huytieu/decision-model-leaderboard
/plugin install decision-models@decision-model-leaderboard
```

## Claude Code MCP only

```bash
claude mcp add decision-models -- npx -y decision-model-leaderboard mcp
# with a key for live calls
claude mcp add decision-models -e OPENROUTER_API_KEY=sk-or-... -- npx -y decision-model-leaderboard mcp
```

## Codex CLI

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.decision-models]
command = "npx"
args = ["-y", "decision-model-leaderboard", "mcp"]
env_vars = ["OPENROUTER_API_KEY", "SUBQ_API_KEY"]
```

Or run `codex mcp add decision-models -- npx -y decision-model-leaderboard mcp`. Codex reads `AGENTS.md` in this repo for the instructions.

## Gemini CLI

```bash
gemini extensions install https://github.com/huytieu/decision-model-leaderboard
```

The extension loads `GEMINI.md`, the skill in `skills/`, and the MCP server from `gemini-extension.json`.

## Cursor

Add to `.cursor/mcp.json` in a project, or `~/.cursor/mcp.json` for all projects:

```json
{
  "mcpServers": {
    "decision-models": { "command": "npx", "args": ["-y", "decision-model-leaderboard", "mcp"] }
  }
}
```

Copy `.cursor/rules/decision-models.mdc` into your project's `.cursor/rules/` for the instructions.

## VS Code and GitHub Copilot

Add to `.vscode/mcp.json`:

```json
{
  "servers": {
    "decision-models": { "type": "stdio", "command": "npx", "args": ["-y", "decision-model-leaderboard", "mcp"] }
  }
}
```

Copy `.github/copilot-instructions.md` into your repo for the instructions.

## Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`, then refresh in the Cascade MCP panel:

```json
{
  "mcpServers": {
    "decision-models": { "command": "npx", "args": ["-y", "decision-model-leaderboard", "mcp"] }
  }
}
```

## Cline

Open the MCP Servers icon in the Cline panel, choose Configure, then Configure MCP Servers. Add to `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "decision-models": { "command": "npx", "args": ["-y", "decision-model-leaderboard", "mcp"], "disabled": false }
  }
}
```

## Any other agent

- Copy `skills/decision-models/SKILL.md` and its `references/` folder into the agent's skills or rules folder, or paste it into the system prompt.
- Agents that read `AGENTS.md` pick up the instructions from this repo's root file.
- Any MCP client can run `npx -y decision-model-leaderboard mcp` as a stdio server.
- No MCP: use the CLI, `npx -y decision-model-leaderboard pick "<task>"`.

## Check it works

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | npx -y decision-model-leaderboard mcp
```
