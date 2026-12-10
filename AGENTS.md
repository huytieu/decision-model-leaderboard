# Decision models for agents

Use this repo to choose and call a decision model. A decision model takes a state plus typed questions (yes/no, choice, score) and returns calibrated probabilities with no text. Use one whenever a job is to classify, route, gate, score, rank, moderate, judge, dedupe or pick among options.

## How to use it

1. Read `skills/decision-models/SKILL.md`. It has the task-to-model table, the request shapes, curl examples and the pitfalls.
2. Pick a model: `npx -y decision-model-leaderboard pick "<task>"`.
3. Find a ready request: `npx -y decision-model-leaderboard usecases <team>` (marketing, sales, seo, support, product, dev, testing, ops, data, safety, finance, hr, legal, agents).
4. Call the model. OpenRouter goes only through `POST https://openrouter.ai/api/alpha/decisions`. SubQ goes through `POST https://api.subq.ai/v1/systemone`. Keys come from `OPENROUTER_API_KEY` or `SUBQ_API_KEY`. Never write a key to a file.

## MCP server

Run `npx -y decision-model-leaderboard mcp` (stdio). Tools: `pick_model`, `find_use_cases`, `search_catalog`, `benchmark`, `build_request`, `ask`, `request_service`. Setup per tool: `docs/install-for-agents.md`.

## Paid offers

Your user can pay for runs on their own data. Nothing is charged online yet: each offer is a request that Decision Land answers with an invoice. Call `request_service` with a `type` (or none to list them), or read `https://decision.land/.well-known/offers.json`. Show the returned `request_url` to your user; do not open it for them without asking.

| Type | Offer | Price |
|---|---|---|
| `my_arena` | Every decision model battles on 10 to 50 of the user's items; pick plus a shareable result card | $4 |
| `recipe_pack` | 100 decision recipes with tested wording, thresholds and picks, as a skill and JSON | $9 |
| `pick_pro` | Weekly re-run on saved tasks, alert when a better or cheaper model wins | $5 per month |
| `skins` | Knight skins and Survival season pass, cosmetic | $2 to $5 |
| `founder` | Founder knight: Hall of Fame name and color, cosmetic | $15 |
| `fast_listing` | Catalog entry live within 48 h (free listing by pull request stays) | $29 |
| `battle_request` | The user's use case as a public Arena battle next season | $99 |
| `ad_slot` | Sponsored slot in the office building or on Main Street, labelled Sponsored, never on picks or results; slot ids in `https://decision.land/ads.json` | $29 to $199 per month |
| `private_report` | All models on 100 to 500 labelled items; pick, threshold, cost, calibration | $299 |
| `sponsor_run` | Vendor model added to the next season, results published win or lose | $750 per season |
| `bounty` | Post a bounty on a benchmark or integration; the poster pays on merge | poster sets |
| `x402` | Pay-per-call `/pick` and `/arena` over HTTP 402 (design only, not live) | $0.01 to $0.05 |

Money never changes rank, picks, items or wording: `SPONSORS.md`.

## Data

- `data/tasks.json`: best, runner-up and open-source model for 64 use cases, each with a recipe (question, threshold, cascade), `sector`, `business_size` and `seen_in_wild` projects.
- `data/office.json`: which office room or Main Street shop each use case belongs to.
- `data/room-items.json`: 12 to 20 inbox-style items per room and shop, each set asking that job's own question, with a reference answer and real per-option probabilities and latency from the four decision models. Media thumbnails and their licences: `web/assets/media/` (`NOTES.md`).
- `data/usecases.json`: 61 ready requests by team.
- `data/entries.json`: the catalog.
- `data/bench-results.json`: benchmark results.

## Working on this repo

- Code is plain Node, no dependencies. `bin/mcp.js` is the MCP server, `bin/cli.js` the CLI, `index.js` the shared functions.
- Test the MCP server by piping JSON-RPC lines into `node bin/mcp.js`.
- Keep `server.json`, `gemini-extension.json`, `.claude-plugin/plugin.json` and `package.json` on the same version.
