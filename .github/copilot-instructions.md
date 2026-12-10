# Decision models

Use this repo to choose and call a decision model. A decision model takes a state plus typed questions (yes/no, choice, score) and returns calibrated probabilities with no text. Use one when a job is to classify, route, gate, score, rank, moderate or judge.

- Read `skills/decision-models/SKILL.md` for the task-to-model table, request shapes and pitfalls.
- Pick a model: `npx -y decision-model-leaderboard pick "<task>"`.
- Ready requests by team: `npx -y decision-model-leaderboard usecases <team>`.
- MCP server: `npx -y decision-model-leaderboard mcp`. Setup in `docs/install-for-agents.md`.
- Data: `data/tasks.json`, `data/usecases.json`, `data/entries.json`.
