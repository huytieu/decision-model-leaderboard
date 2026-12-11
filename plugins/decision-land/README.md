# Decision Land plugin (v0.4.0)

YOLO or no YOLO? The `/yolo` command and the `yolo-merge` skill run decision models on your branch's diff in about a second. They print the verdict (YOLO or NO YOLO), risk by area, likely bug types with file and line, and the skill to run on each hotspot. The `decision-models` skill and MCP server pick and call the right decision model for classify, route, gate, score and moderate jobs.

The command runs `npx -y decision-model-leaderboard yolo`. Local diffs go from your machine to a decision model on OpenRouter with your own `OPENROUTER_API_KEY`; decision.land receives nothing. The MCP server is not part of this plugin; add it with `claude mcp add decision-models -- npx -y decision-model-leaderboard mcp`.

Benchmark on 350 public PRs, method and data: https://decision.land/pr/ . Source: https://github.com/huytieu/decision-model-leaderboard . Privacy: https://decision.land/privacy/ . License: MIT.
