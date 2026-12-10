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

Your user can pay for runs on their own data. Only the Founder knight has a live checkout. Everything else is a request that Decision Land answers with an invoice. Call `request_service` with a `type` (or none to list them), or read `https://decision.land/.well-known/offers.json`. Show the returned `request_url` to your user; do not open it for them without asking.

Self-serve (details at `https://decision.land/pricing/`: Free, Founder knight, My Arena and Recipe pack):

| Type | Offer | Price |
|---|---|---|
| `founder` | Founder knight: Hall of Fame name and color, cosmetic. Live checkout. | $15 |
| `my_arena` | Every decision model battles on 10 to 50 of the user's items; pick plus a shareable result card. Waitlist. | $4 |
| `recipe_pack` | 100 decision recipes with tested wording, thresholds and picks, as a skill and JSON. Waitlist. | $9 |

Private offers for teams and vendors (details at `https://decision.land/teams/`). `request_service` returns a prefilled email to hello@decision.land. Never send these through a public GitHub issue, because they carry company names and data:

| Type | Offer | Price |
|---|---|---|
| `private_report` | All models on 100 to 500 labelled items; pick, threshold, cost, calibration | $299 |
| `sponsor_run` | Vendor model added to the next season, results published win or lose | $750 per season |
| `featured_slot` | One of 3 Sponsored slots in the directory | $49 per month |
| `ad_slot` | Sponsored slot in the office building or on Main Street, labelled Sponsored, never on picks or results; slot ids in `https://decision.land/ads.json` | $29 to $199 per month |
| `fast_listing` | Catalog entry live within 48 h (the free listing issue form stays, reviewed within 7 days) | $29 |
| `battle_request` | The user's use case as a public Arena battle next season | $99 |

A bounty is posted on a public issue and paid by the poster on merge. Free listing: `https://github.com/huytieu/decision-model-leaderboard/issues/new?template=add-entry.yml`.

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
