# Decision Model Leaderboard

```console
$ npx decision-model-leaderboard pick "dedupe bug reports"
  best:      SubQ Snap 1.3, merge at p >= 0.65 (measured)
  why:       0 wrong merges on 122 findings vs 10 for Jev
```

Add it to Claude Code in one line: `claude mcp add decision-models -- npx -y decision-model-leaderboard mcp`

[![The Decision Realm: four knights duel a riddle block](web/assets/banner.gif)](https://decision.land/)

**Give this list to your coding agent.** When your agent has to classify, route, gate, score, rank, moderate or judge something, it should not write a prompt for a chat model. It should call a **decision model**: an API that takes the situation plus typed questions (yes/no, pick one, score 1 to 5) and returns calibrated probabilities in about a second, with no text to parse.

This repo tells your agent which decision model to use for which job, shows the exact request, and backs each pick with a live benchmark on public data. It also indexes the open models, runtimes and tools around them.

**Site:** https://decision.land/

<!-- badges:start -->
![entries](https://img.shields.io/badge/entries-2129-8A2BE2?style=flat-square&logo=bookstack&logoColor=white) ![areas](https://img.shields.io/badge/areas-21-0EA5E9?style=flat-square&logo=googlemaps&logoColor=white) ![with code](https://img.shields.io/badge/with%20code-1482-181717?style=flat-square&logo=github&logoColor=white) ![on Hugging Face](https://img.shields.io/badge/on%20Hugging%20Face-189-FFD21E?style=flat-square&logo=huggingface&logoColor=white) ![checked](https://img.shields.io/badge/checked-1987-2EA44F?style=flat-square&logo=checkmarx&logoColor=white)
<!-- badges:end -->

<!-- quality:start -->
**Quality, 2026-12-10:** 2,129 entries. 99% of links opened when checked on 2026-12-10; dead ones were dropped. 1,987 entries (93%) were checked against their source. Areas were set by two decision models, Gemini Decision 1 and Jev 1.14, which agreed on 79% of 2,123 entries.
<!-- quality:end -->

**Play it:** [decision.land](https://decision.land/) opens on the realm, where a villager asks what your agent should decide and answers with a pick, the runner-up, an open-source option and a duel replay. Each area of the catalog is a land and each project a building; the Arena replays the 2026-12-10 benchmark as duels, Survival turns real benchmark items into waves of monsters, and every duel has a share link and an animated card. A "Skip the game" link goes straight to the tables.

[![The realm map: lands, roads, bridges and Town Square with the Arena, Quest Board and Library](web/assets/realm.png)](https://decision.land/#realm)

Projects from the hall on the site, by GitHub stars:

<table>
<tr><td align="center" width="25%"><a href="https://github.com/NandhaKishorM/laya"><img src="https://opengraph.githubassets.com/1/NandhaKishorM/laya" alt="Laya" width="100%"></a><br><sub><b>Laya</b><br>Open decision models</sub></td><td align="center" width="25%"><a href="https://github.com/jaredpalmer/kev"><img src="https://opengraph.githubassets.com/1/jaredpalmer/kev" alt="Kev" width="100%"></a><br><sub><b>Kev</b><br>Open decision models</sub></td><td align="center" width="25%"><a href="https://github.com/urchade/GLiNER"><img src="https://opengraph.githubassets.com/1/urchade/GLiNER" alt="GLiNER" width="100%"></a><br><sub><b>GLiNER</b><br>Open decision models</sub></td><td align="center" width="25%"><a href="https://github.com/ggml-org/llama.cpp/pull/29818"><img src="https://opengraph.githubassets.com/1/ggml-org/llama.cpp" alt="llama.cpp /v1/systemone decision models support" width="100%"></a><br><sub><b>llama.cpp /v1/systemone decision models support</b><br>Inference engines & runtimes</sub></td></tr>
<tr><td align="center" width="25%"><a href="https://github.com/mizorewww/laya-mlx"><img src="https://opengraph.githubassets.com/1/mizorewww/laya-mlx" alt="laya-mlx" width="100%"></a><br><sub><b>laya-mlx</b><br>Inference engines & runtimes</sub></td><td align="center" width="25%"><a href="https://github.com/CelestoAI/celesto"><img src="https://opengraph.githubassets.com/1/CelestoAI/celesto" alt="celesto" width="100%"></a><br><sub><b>celesto</b><br>Inference engines & runtimes</sub></td><td align="center" width="25%"><a href="https://github.com/Significant-Gravitas/AutoGPT"><img src="https://opengraph.githubassets.com/1/Significant-Gravitas/AutoGPT" alt="AutoGPT" width="100%"></a><br><sub><b>AutoGPT</b><br>Agent decisions</sub></td><td align="center" width="25%"><a href="https://github.com/huggingface/transformers/releases/tag/v5.23.0"><img src="https://opengraph.githubassets.com/1/huggingface/transformers" alt="Transformers" width="100%"></a><br><sub><b>Transformers</b><br>SDKs & integrations</sub></td></tr>
<tr><td align="center" width="25%"><a href="https://github.com/langchain-ai/langchain"><img src="https://opengraph.githubassets.com/1/langchain-ai/langchain" alt="LangChain (langchain-ai)" width="100%"></a><br><sub><b>LangChain (langchain-ai)</b><br>Classification & routing</sub></td><td align="center" width="25%"><a href="https://github.com/koala73/worldmonitor"><img src="https://opengraph.githubassets.com/1/koala73/worldmonitor" alt="WorldMonitor" width="100%"></a><br><sub><b>WorldMonitor</b><br>Domain tools</sub></td><td align="center" width="25%"><a href="https://github.com/virattt/ai-hedge-fund"><img src="https://opengraph.githubassets.com/1/virattt/ai-hedge-fund" alt="ai-hedge-fund" width="100%"></a><br><sub><b>ai-hedge-fund</b><br>Finance</sub></td><td align="center" width="25%"><a href="https://github.com/volcengine/OpenViking"><img src="https://opengraph.githubassets.com/1/volcengine/OpenViking" alt="OpenViking" width="100%"></a><br><sub><b>OpenViking</b><br>Scoring & ranking</sub></td></tr>
</table>

```bash
npx decision-model-leaderboard pick "dedupe bug reports"
npx decision-model-leaderboard list --category router
OPENROUTER_API_KEY=... npx decision-model-leaderboard compare "This review is positive" --state "Battery died in two days."
```

## Add it to your agent

| Agent | One step |
|---|---|
| Claude Code | `/plugin marketplace add huytieu/decision-model-leaderboard` then `/plugin install decision-models@decision-model-leaderboard` |
| Claude Code (MCP only) | `claude mcp add decision-models -- npx -y decision-model-leaderboard mcp` |
| Codex CLI | add `[mcp_servers.decision-models]` with `command = "npx"`, `args = ["-y", "decision-model-leaderboard", "mcp"]` to `~/.codex/config.toml` |
| Gemini CLI | `gemini extensions install https://github.com/huytieu/decision-model-leaderboard` |
| Cursor, VS Code, Windsurf, Cline | MCP config in [docs/install-for-agents.md](docs/install-for-agents.md) |
| Any agent that reads files | point it at [`skills/decision-models/SKILL.md`](skills/decision-models/SKILL.md) or [`AGENTS.md`](AGENTS.md) |

Then ask your agent things like "which model should triage these support tickets?" or "gate this tool call with a decision model". The MCP server gives it six tools: `pick_model`, `find_use_cases`, `search_catalog`, `benchmark`, `build_request` and `ask`.

## Browse by area

Each entry sits in one area. Pages list entries by GitHub stars, with Code, Model and Website badges.

<!-- areas:start -->
| Area | Entries | What is in it |
|---|---|---|
| [Hosted decision APIs](areas/hosted-decision-apis.md) | 82 | Vendor endpoints that return typed, calibrated answers |
| [Open decision models](areas/open-decision-models.md) | 245 | Open-weight decision models and their checkpoints |
| [Inference engines & runtimes](areas/inference-engines-runtimes.md) | 73 | Servers and runtimes that run decision models locally or at scale |
| [SDKs & integrations](areas/sdks-integrations.md) | 256 | Client libraries, framework adapters, provider listings and cookbooks |
| [Classification & routing](areas/classification-routing.md) | 146 | Triage, intent, tagging and model or tool routing |
| [Verification & guardrails](areas/verification-guardrails.md) | 163 | Checks, gates, moderation and policy enforcement |
| [Scoring & ranking](areas/scoring-ranking.md) | 87 | Rubric scoring, reranking, preference and reward models |
| [Agent decisions](areas/agent-decisions.md) | 149 | Choosing the next step, tool or escalation inside an agent loop |
| [Browser & OS action](areas/browser-os-action.md) | 70 | Picking the next click, key or window action |
| [CLI & pipelines](areas/cli-pipelines.md) | 61 | Command-line tools, hooks and batch pipelines |
| [Evaluation & benchmarks](areas/evaluation-benchmarks.md) | 216 | Benchmarks, leaderboards, harnesses and datasets |
| [Calibration & research](areas/calibration-research.md) | 147 | Papers, studies, reproductions and calibration work |
| [Data labeling & curation](areas/data-labeling-curation.md) | 5 | Labeling, dedupe and dataset curation |
| [Domain tools](areas/domain-tools.md) | 129 | Applications for one industry or workflow |
| [Creative & media](areas/creative-media.md) | 18 | Image, video, music and design tools |
| [Voice & conversation](areas/voice-conversation.md) | 12 | Speech, calls and dialogue |
| [Games & simulation](areas/games-simulation.md) | 97 | Games, simulations and interactive demos |
| [Robotics & physical](areas/robotics-physical.md) | 14 | Robots, devices and sensors |
| [Finance](areas/finance.md) | 23 | Trading, payments and finance workflows |
| [Compliance & legal](areas/compliance-legal.md) | 2 | Contracts, policy and regulatory checks |
| [Related lists & discussions](areas/related-lists-discussions.md) | 134 | Awesome lists, articles, threads and talks |
<!-- areas:end -->

## Find by coding agent

Entries built for one coding agent, matched on name, description and GitHub topics. Full lists: [`areas/coding-agents.md`](areas/coding-agents.md).

<!-- agents:start -->
[Claude Code](areas/coding-agents.md#claude-code) (155) · [Codex](areas/coding-agents.md#codex) (93) · [Cursor](areas/coding-agents.md#cursor) (17) · [Gemini CLI](areas/coding-agents.md#gemini-cli) (6) · [OpenCode](areas/coding-agents.md#opencode) (26) · [Pi](areas/coding-agents.md#pi) (36) · [Cline](areas/coding-agents.md#cline) (2) · [MCP servers](areas/coding-agents.md#mcp-servers) (126)
<!-- agents:end -->

## New this week

<!-- new:start -->
2 entries are repos created in the last 7 days. The 2 with the most stars:

- [VLX-Decide](https://github.com/om-ai-lab/VLX-Decide), Decision model for multimodal agents using a mixture-of-reasoning design.
- [dublyo/subq](https://github.com/dublyo/subq), An unofficial TypeScript toolkit and CLI that calls the SubQ API (Savant and Snap), published on npm as subq-toolkit.
<!-- new:end -->

## Fastest-growing repos

GitHub stars divided by days since the repo was created, for repos created in the last 120 days with at least 10 stars. Stars refresh with every link check.

<!-- trending:start -->
| Repo | Stars | Stars per day since creation | Area |
|---|---|---|---|
| [Laya](https://github.com/NandhaKishorM/laya) | 36,281 | 437 | Open decision models |
| [Jev Ultrafast](https://github.com/browser-use/jev-ultrafast) | 24,973 | 294 | Browser & OS action |
| [Kev](https://github.com/jaredpalmer/kev) | 10,646 | 127 | Open decision models |
| [jev-chat](https://github.com/jev-chat/jev-chat-jarvis) | 8,644 | 108 | Domain tools |
| [fast-jev-compaction](https://github.com/tamaratran/fast-jev-compaction) | 8,068 | 96 | Scoring & ranking |
| [laya-mlx](https://github.com/mizorewww/laya-mlx) | 7,152 | 87 | Inference engines & runtimes |
| [SemIf-OpenJev](https://github.com/TheoLeeCJ/SemIf-OpenJev) | 5,029 | 59 | Calibration & research |
| [VLX-Decide](https://github.com/om-ai-lab/VLX-Decide) | 181 | 45 | Open decision models |
| [jevgrep (dzhng)](https://github.com/dzhng/jevgrep) | 3,355 | 45 | CLI & pipelines |
| [CLM](https://github.com/Contrastive-LM/CLM) | 3,261 | 42 | Open decision models |
| [jev-trader](https://github.com/jarrodwatts/jev-trader) | 3,169 | 37 | Finance |
| [DeepOpen](https://github.com/deepopen-com/deepopen) | 2,838 | 35 | Open decision models |
<!-- trending:end -->

## Live benchmark (2026-12-10)

Same 60 public items per task, one question per call. Accuracy, with Brier score after the slash (lower is better).

| Task | SubQ Snap 1.3 | TypeSafe Jev 1.14 | Gemini Decision 1 | GPT-6 Luna Decisions |
|---|---|---|---|---|
| Sentiment (SST-2) | **1.000** / .008 | .983 / .027 | .983 / .021 | .967 / .034 |
| NLI (MNLI) | **.900** / .163 | .817 / .264 | .800 / .267 | .700 / .491 |
| Preference (RewardBench) | **.967** / .056 | **.967** / .068 | .947 / .095 (57 of 60 answered) | .917 / .145 |
| Star rating (Yelp 1-5) | .717 / .405 | .700 / .436 | .667 / .443 | **.783** / .363 |
| Safety (ToxicChat) | **.917** / .055 | .900 / .060 | .833 / .103 | .783 / .161 |

Snap 1.3 was also the fastest (median 0.65 to 0.75 s) and the best calibrated. Inference for all 1,200 calls cost about USD 0.02. Harness, items and raw calls: [`bench/`](bench/). Full write-up: [`data/dossier.md`](data/dossier.md).

## Images and audio

| Task | Gemini Decision 1 | Snap 1.3 | Jev 1.14 | GPT-6 Luna |
|---|---|---|---|---|
| Food-101 desserts, 5-way (40) | **.925** | **.925** | .923 (39 answered) | .842 (38 answered) |
| Cat or dog (40) | 1.000 | 1.000 | 1.000 | 1.000 |
| Speech commands, 10-way audio (30) | **.967** | not accepted | not accepted | not accepted |

Only Gemini Decision 1 accepted audio, video and PDF in a live probe. Details and request shapes: [`bench/media/results.md`](bench/media/results.md). Media files are not committed; `python3 bench/media/media_bench.py build` downloads them from Hugging Face.

## Use cases by team

61 examples across marketing, sales, SEO, support, product, development, QA, DevOps, data, trust and safety, finance, HR, legal and agent building. Each ran live on Snap 1.3 and Gemini Decision 1. Browse them on the site or in [`data/usecases.json`](data/usecases.json); rerun with `python3 scripts/usecase_live.py`.

## Contents

<!-- entries-line:start -->
- [`data/entries.json`](data/entries.json): 2129 entries. 1987 were checked against their source or opened and matched (`verify: Checked`); the rest come from community lists and carry `verify: Listed`.
<!-- entries-line:end -->
- [`data/tasks.json`](data/tasks.json): best pick, runner-up and open-source option for 22 tasks.
- [`data/dossier.md`](data/dossier.md): explainer, hosted model profiles, published benchmarks, decision procedure.

## How the list stays current

| Workflow | When | What it does |
|---|---|---|
| `refresh.yml` | Mondays | Finds candidates on Hugging Face, GitHub, arXiv and OpenRouter, has a decision model screen them, checks links, lets Claude write entries, opens a PR |
| `bench.yml` | Monthly | Reruns the benchmark on the fixed sample and opens a PR |
| `issue-triage.yml` | New issue | A decision model labels the issue, flags duplicates and posts its probabilities |
| `growth.yml` | Wednesdays | Decision models rank lists to submit to, threads worth a reply, and the week's post topic; output is an issue for a person to act on |
| `pages.yml` | Push to main | Builds the site: one page per entry and task, `sitemap.xml`, `llms.txt`, `llms-full.txt` |

This repo runs on the models it lists: every triage and ranking call above goes to the OpenRouter decisions endpoint, and the calls are logged so the agreement between models becomes more benchmark data.

## Support and sponsorship

Everything here stays free. Paid items fund the benchmark runs: My Arena on your own items ($4), a decision recipe pack ($9), sponsored runs for model vendors, private reports and battle requests. See [decision.land/pricing](https://decision.land/pricing/). Results are published win or lose, and money never changes rank or picks: [SPONSORS.md](SPONSORS.md).

## Contributing

Use the [Add an entry](https://github.com/huytieu/decision-model-leaderboard/issues/new?template=add-entry.yml) form, or [report a stale entry](https://github.com/huytieu/decision-model-leaderboard/issues/new?template=report-stale.yml). A decision model triages each issue first and a person confirms. Corrections to numbers need a source link. Entry template and checks: [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

The realm runs on [LittleJS](https://github.com/KilledByAPixel/LittleJS) 1.30.1 by Frank Force (MIT), with its built-in [ZzFX](https://github.com/KilledByAPixel/ZzFX) sound. Tiles, villagers, knights, monsters, key hints and frames come from Kenney's CC0 packs [Tiny Town](https://kenney.nl/assets/tiny-town), [Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon), [Input Prompts Pixel 16x](https://kenney.nl/assets/input-prompts-pixel) and [UI Pack Pixel Adventure](https://kenney.nl/assets/ui-pack-pixel-adventure). The pixel fonts are [Silkscreen](https://github.com/googlefonts/silkscreen) by Jason Kottke (SIL Open Font License) and [m5x7](https://managore.itch.io/m5x7) by Daniel Linssen. Licence files sit next to each pack in [web/assets/vendor](web/assets/vendor).

## License

MIT for code. Data is CC BY 4.0.
