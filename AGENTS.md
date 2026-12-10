# Decision models for agents

Use this repo to choose and call a decision model. A decision model takes a state plus typed questions (yes/no, choice, score) and returns calibrated probabilities with no text. Use one whenever a job is to classify, route, gate, score, rank, moderate, judge, dedupe or pick among options.

## How to use it

1. Read `skills/decision-models/SKILL.md`. It has the task-to-model table, the request shapes, curl examples and the pitfalls.
2. Pick a model: `npx -y decision-model-leaderboard pick "<task>"`.
3. Find a ready request: `npx -y decision-model-leaderboard usecases <team>` (marketing, sales, seo, support, product, dev, testing, ops, data, safety, finance, hr, legal, agents).
4. Call the model. OpenRouter goes only through `POST https://openrouter.ai/api/alpha/decisions`. SubQ goes through `POST https://api.subq.ai/v1/systemone`. Keys come from `OPENROUTER_API_KEY` or `SUBQ_API_KEY`. Never write a key to a file.

## MCP server

Run `npx -y decision-model-leaderboard mcp` (stdio). Tools: `pick_model`, `find_use_cases`, `search_catalog`, `benchmark`, `build_request`, `ask`. Setup per tool: `docs/install-for-agents.md`.

## Data

- `data/tasks.json`: best, runner-up and open-source model for 22 tasks.
- `data/usecases.json`: 61 ready requests by team.
- `data/entries.json`: the catalog.
- `data/bench-results.json`: benchmark results.

## Working on this repo

- Code is plain Node, no dependencies. `bin/mcp.js` is the MCP server, `bin/cli.js` the CLI, `index.js` the shared functions.
- Test the MCP server by piping JSON-RPC lines into `node bin/mcp.js`.
- Keep `server.json`, `gemini-extension.json`, `.claude-plugin/plugin.json` and `package.json` on the same version.
