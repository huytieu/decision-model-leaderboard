# Decision Model Leaderboard

**Give this list to your coding agent.** When your agent has to classify, route, gate, score, rank, moderate or judge something, it should not write a prompt for a chat model. It should call a **decision model**: an API that takes the situation plus typed questions (yes/no, pick one, score 1 to 5) and returns calibrated probabilities in about a second, with no text to parse.

This repo tells your agent which decision model to use for which job, shows the exact request, and backs each pick with a live benchmark on public data. It also indexes the open models, runtimes and tools around them.

**Site:** https://huytieu.github.io/decision-model-leaderboard/

<!-- badges:start -->
![entries](https://img.shields.io/badge/entries-2157-8A2BE2?style=flat-square&logo=bookstack&logoColor=white) ![areas](https://img.shields.io/badge/areas-21-0EA5E9?style=flat-square&logo=googlemaps&logoColor=white) ![with code](https://img.shields.io/badge/with%20code-1506-181717?style=flat-square&logo=github&logoColor=white) ![on Hugging Face](https://img.shields.io/badge/on%20Hugging%20Face-189-FFD21E?style=flat-square&logo=huggingface&logoColor=white) ![checked](https://img.shields.io/badge/checked-241-2EA44F?style=flat-square&logo=checkmarx&logoColor=white)
<!-- badges:end -->

![Map of decision models: each category is a land, each project a castle, town or village](web/assets/map.svg)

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
| [Hosted decision APIs](areas/hosted-decision-apis.md) | 71 | Vendor endpoints that return typed, calibrated answers |
| [Open decision models](areas/open-decision-models.md) | 188 | Open-weight decision models and their checkpoints |
| [Inference engines & runtimes](areas/inference-engines-runtimes.md) | 115 | Servers and runtimes that run decision models locally or at scale |
| [SDKs & integrations](areas/sdks-integrations.md) | 260 | Client libraries, framework adapters, provider listings and cookbooks |
| [Classification & routing](areas/classification-routing.md) | 177 | Triage, intent, tagging and model or tool routing |
| [Verification & guardrails](areas/verification-guardrails.md) | 172 | Checks, gates, moderation and policy enforcement |
| [Scoring & ranking](areas/scoring-ranking.md) | 112 | Rubric scoring, reranking, preference and reward models |
| [Agent decisions](areas/agent-decisions.md) | 120 | Choosing the next step, tool or escalation inside an agent loop |
| [Browser & OS action](areas/browser-os-action.md) | 70 | Picking the next click, key or window action |
| [CLI & pipelines](areas/cli-pipelines.md) | 67 | Command-line tools, hooks and batch pipelines |
| [Evaluation & benchmarks](areas/evaluation-benchmarks.md) | 239 | Benchmarks, leaderboards, harnesses and datasets |
| [Calibration & research](areas/calibration-research.md) | 200 | Papers, studies, reproductions and calibration work |
| [Data labeling & curation](areas/data-labeling-curation.md) | 16 | Labeling, dedupe and dataset curation |
| [Domain tools](areas/domain-tools.md) | 32 | Applications for one industry or workflow |
| [Creative & media](areas/creative-media.md) | 27 | Image, video, music and design tools |
| [Voice & conversation](areas/voice-conversation.md) | 11 | Speech, calls and dialogue |
| [Games & simulation](areas/games-simulation.md) | 95 | Games, simulations and interactive demos |
| [Robotics & physical](areas/robotics-physical.md) | 15 | Robots, devices and sensors |
| [Finance](areas/finance.md) | 17 | Trading, payments and finance workflows |
| [Compliance & legal](areas/compliance-legal.md) | 11 | Contracts, policy and regulatory checks |
| [Related lists & discussions](areas/related-lists-discussions.md) | 142 | Awesome lists, articles, threads and talks |
<!-- areas:end -->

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
- [`data/entries.json`](data/entries.json): 2157 entries. 241 were checked against their source; the rest come from community lists and carry `verify: Listed`.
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

## Contributing

Open an issue with a link. A decision model triages it first and a person confirms. Corrections to numbers need a source link.

## License

MIT for code. Data is CC BY 4.0.
