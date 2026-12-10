# Decision Model Leaderboard: full write-up

Captured 2026-12-10. Every number has a source in the sections below or in `entries.json`. Vendor numbers are marked as vendor numbers. "Unknown" means no opened page stated the value.

## Explainer

A decision model answers a fixed question about a situation and tells you how sure it is. Think of a vending machine with labelled buttons: you put in the situation, it lights each button with a percentage, and it writes no essay. You get the answer in a tenth of a second and pay almost nothing per call.

**Mechanism.** You send a `state` (text, JSON, and for some models images, audio or video) plus a set of named, typed questions. The System One shape (TypeSafe origin, `POST /v1/systemone`) has three base types. A `noul` question is yes/no and returns P(yes). A `choice` question lists options (Jev allows 1 to 255, SubQ Snap 2 to 2,500) and returns a probability for each option. A `score` question has ordered levels (1 to 10 on Jev) and returns a distribution over levels plus an expected value. Jev 1.14 adds an experimental `box` type that returns image coordinates. OpenAI uses its own shape (`POST /v1/decisions`, types `predicate`, `choice`, `score`), and gateways such as OpenRouter, Portkey and ngrok convert between the two shapes.

The model reads the state and the questions once and reads the answer from a decision head or from option-token logits. It generates no text, so vendors bill input tokens only ($0.004 to $0.24 per 1M) and output is free. Artificial Analysis (AA) measures 61 ms to 354 ms per task for decision models. Chat models acting as judges need 3 s to 32 s per task for the same accuracy band.

**Calibration.** The probabilities are the product. You set a threshold ("merge if p >= 0.65", "escalate to a reviewer if p(pass) < 0.85") and the threshold only means something if 0.9 confidence is right about 90% of the time. Two metrics measure this. Brier score is the mean squared error of the probabilities (lower is better). Expected Calibration Error (ECE) bins answers by confidence and averages the gap between confidence and accuracy (lower is better). Four 2026 papers show why you must check calibration on your own data:

- "Confidence Is Not a Promise" (arXiv 2610.36311): thresholds set from point estimates broke their accuracy promise in 147 of 190 evaluations. Learn-then-Test thresholds kept every promise. Jev kept a 95% promise in 8 of 51 locales.
- Rafe & Das (arXiv 2610.00346): swapping the order of yes/no flipped 50.5 of 100 Jev answers.
- "Labels Override Definitions" (arXiv 2610.02586): open typed models follow the option label more than its definition. Neutral letters (A, B) raised accuracy by about 0.15.
- "Typed Decision Probabilities Can Fail Silently" (arXiv 2611.40528): 3 of 13 systems did worse than the base rate, and for one hosted service the better question type (noul or choice) flipped between runs.

**Comparison with neighbouring tools.**

| Tool | What it returns | Where it differs from a decision model |
|---|---|---|
| Chat LLM with JSON output | Generated tokens that parse into a label, sometimes a verbal confidence | 10 to 200 times slower (Claude Haiku 5.5 Max: AA index 76.5 at 32,323 ms per task; Snap 1.3: 76.9 at 138 ms). Pays for output tokens. Confidence is a generated number with no calibration guarantee. Can reason over many steps and explain itself. |
| Reward model | One scalar per response (Skywork-Reward-V2, Nemotron Reward) | Trained on preference pairs for RLHF and best-of-N. Scores compare only within one prompt and carry no probability meaning. No question schema. |
| Guard classifier | Safe/unsafe plus a category from a fixed or policy-defined taxonomy (Llama Guard 4, Shieldstral, OpenAI Moderation) | Tuned for one job: harm detection. Strong recall on known harm sets, no general questions. |
| Router | The model (and effort) to send a prompt to | A router is an application of a decision. OpenRouter Auto Router asks a decision model (Jev) to rate 11 aspects of each request and then picks a model. RouteLLM and semantic-router use trained classifiers or embeddings. |
| Reranker | A relevance score per (query, document) pair (Cohere Rerank, Qwen3-Reranker) | Scores sort candidates. Cohere states the score is relative, so a fixed threshold across queries is unsafe. |

## Hosted decision models

The three highest-volume endpoints (Jev, Snap, Gemini Decision 1) and OpenAI Decisions get full blocks. The rest follow in shorter blocks with the same fields.

### SubQ Snap 1.3 (Subquadratic)

- **Endpoint:** `POST https://api.subq.ai/v1/systemone`, model `subq-snap-1.3` (alias `subq-snap-latest`). Not on OpenRouter's decisions list on 2026-12-10. Vercel AI SDK provider `@ai-sdk/subquadratic`.
- **Interface:** System One shape; 1 to 256 questions; noul, choice (2 to 2,500 options), score (2 to 10 levels); up to 16 images. Built on Subquadratic Sparse Attention (SSA).
- **Limits:** 393,216-token context; images 4 MiB each, 23 MiB total; 32 MiB request body.
- **Pricing:** input only. Third-party listings give $0.04 per 1M input; the docs models page showed it as free when read; 7 days of free access at launch. The live run got no cost field back.
- **Versions:** 1.3 released 2026-12-07. 1.2 shut down 2026-12-07; 1.1 and `subq-snap-preview` shut down 2026-11-11.
- **Strengths:** #1 on AA Decision Index v2.1 (76.9) at 138 ms per task; best AA-Symmetry (92.2, consistency under rephrasing and reordering); When2Call 96.3%; Brier 0.14 (was 0.17 on 1.2). Best or tied best on 4 of 5 tasks in the live run, with the lowest Brier and ECE on average and the fastest p50. Locally: 0 wrong merges on 122 findings in repeat-finding dedup.
- **Weaknesses:** at chance telling buggy from fixed code (26/60, 24/60, 30/60 across prompt variants, local). Direct API only, so no OpenRouter fallback. Pricing page and listings disagree. Version churn: two shutdowns in four weeks.
- **Use cases:** duplicate and repeat-finding merges, pairwise preference, claim checks, high-stakes classification, long-context triage up to 384k, tool-call gating.

### TypeSafe Jev 1.14 (TypeSafe AI)

- **Endpoint:** `POST https://api.typesafe.ai/v1/systemone`. Also OpenRouter `typesafe/jev-1.14`, Vercel `typesafe-ai/jev`, Databricks Unity Gateway (preview), Portkey, ngrok, Eden AI, LLM Gateway.
- **Interface:** state plus a `questions` map keyed by id; noul, choice (1 to 255 options), score (1 to 10 levels), `box` (experimental, 1.14 only, needs header `TypeSafe-Danger-Zone-Images`). SDKs: Python and JS (MIT).
- **Limits:** 64k tokens per request and 32k per question; 262k with header `TypeSafe-Danger-Zone-Long-Context`; no cap on question count; per-org rate limits, 429 with retry-after.
- **Pricing:** $0.042 per 1M input; output free. Jev counts about 2 times the input tokens of other models for the same text (137,725 vs 73,780 to 86,745 tokens in the live run), so the effective price is near $0.08 per 1M of your text.
- **Versions:** `jev-1.14.0` (2026-10-14; `jev-latest` and `jev-preview` point to it); `jev-1.13.0` (2026-09-18).
- **Strengths:** the reference implementation every other vendor copies; 92 ms per task on AA; widest gateway and SDK support; only hosted model with `box`. Live run: 0.873 mean accuracy, tied best on preference (0.967).
- **Weaknesses:** AA index 66.2 (mid-pack); When2Call 80.8%. S1-Evo attack reaches 71.99% success on jev-1.14 by editing untrusted fields. ALFWorld 35% vs 54.5% for Qwen3.8-27B (multi-step play). Local dedup: 10 wrong merges of 122.14 still answers through OpenRouter.
- **Use cases:** lane/effort routing, claim-check and AC pre-gates, filler-word classification, OpenRouter Auto Router backend, image box localization.

### Google Gemini Decision 1

- **Endpoint:** Gemini Developer API v1beta, `POST https://generativelanguage.googleapis.com/v1beta/decisions`; SDK `client.decisions.create` (google-genai). Also `google/gemini-decision-1` on OpenRouter and Vercel. Docs: https://ai.google.dev/gemini-api/docs/decisions-api
- **Interface:** yes/no, choice (2 to 255 options) and rubric questions; state can be text, image, audio, video or PDF.
- **Limits:** 1 to 1,000 questions per request; 262,144-token context shared by state and questions; question keys 1 to 64 chars `[A-Za-z0-9_-]`; Vertex AI not yet available.
- **Pricing:** $0.10 per 1M input; output free; shared input billed once per request; free tier in AI Studio.
- **Versions:** one version, announced 2026-11-11.
- **Strengths:** most questions per call; only major model with audio, video and PDF state; best published top-1 ECE (0.0250 vs Jev 0.0494, Luna 0.0721, vendor table); 150 to 250 ms up to 16k tokens (vendor). Fewest input tokens per call in the live run. Locally, 68% to 73% on reversed-fix vs unrelated diff pairs, equal to or above Snap.
- **Weaknesses:** AA index 66.0; When2Call 75.2%. Google's prohibited-use filter returned HTTP 400 "Input blocked" on 3 of 60 reward-bench safety items in the live run, so a moderation pipeline loses exactly the inputs it most needs to judge. Live NLI 0.800 and safety 0.833 trail Snap and Jev.
- **Use cases:** multimodal moderation, bulk rubric scoring with hundreds of questions per document, media triage, diff-pair comparison.

### OpenAI Decisions API (gpt-6-luna)

- **Endpoint:** `POST /v1/decisions`, model `gpt-6-luna` (only model). Aggregator slug `openai/gpt-6-luna-decisions`. Docs: https://developers.openai.com/api/docs/guides/decisions
- **Interface:** OpenAI shape: `input` (string or Responses-style messages with text, image, `input_json`), `questions` array with `name`, types `predicate`, `choice` (`choices`), `score` (`levels`).
- **Limits:** 1 to 400 questions per request; score has 2 to 10 levels; cache prefix of at least 1,024 tokens; aggregators list a 1.05M context.
- **Pricing:** $0.10 per 1M uncached input; cache hits discounted; cache writes charged; no output charge.
- **Versions:** preview at DevDay 2026-09-29; OpenRouter listing 2026-10-06; GA per docs.
- **Strengths:** longest context (1.05M); best live ordinal score (0.783 exact stars, Brier 0.363); cache discounts for repeated state; about 10 times faster than the Responses API (vendor).
- **Weaknesses:** lowest AA index of the big four (60.2; Luna Max as a chat judge scores 75.7); weakest live NLI (0.700, ECE 0.235), safety (0.783, ECE 0.157) and math-prm preference (0.50); p95 latency spikes to 19.09 s; HackerNoon test logged 9 unresolved answers.
- **Use cases:** long-context gating, rubric scores on a 1-to-5 scale, decisions inside an OpenAI-only stack.

### Liquid AI d1 family (d1, d1.1, d1.2, d1.2-ultra, d1-ultra, d1.3-ultra)

- **Endpoint:** direct `/v1/systemone` (listed by ngrok); OpenRouter `liquid/d1.3-ultra`, `liquid/d1.2`, `~liquid/d1-latest`.
- **Interface:** System One types; text and image.
- **Limits:** 65,536-token context (d1-ultra 32,768).
- **Pricing:** ultra $0.042, d1.2 $0.02 per 1M input; output free.
- **Versions:** d1.3-ultra 2026-11-30 (omnimodal); d1.2 and d1.2-ultra 2026-11-16; d1-ultra 2026-10-15.
- **Strengths:** d1.3-ultra is #2 on AA (76.4, 191 ms, $133 per 1M tasks, When2Call 96.7%); on OpenRouter, so it serves as the closest OpenRouter-reachable alternative to Snap. d1.2 is the budget pick (68.7, 150 ms).
- **Weaknesses:** 65k context; not tested in the live run or locally.
- **Use cases:** triage and gating, extraction-style checks, a Snap fallback through OpenRouter.

### Base Labs Bison 1, Mammoth 1, Elephant 1, Joey 1, Groundhog 1 (Baseten)

- **Endpoint:** OpenRouter `baseten/bison-1`, `mammoth-1`, `elephant-1`, `joey-1`, `groundhog-1`; Baseten.
- **Interface:** System One types. Bases: Bison Gemma 4 31B, Mammoth Qwen3.5-27B, Elephant Qwen3.5-9B, Joey Qwen3.5-2B, Groundhog Gemma 4 26B-A4B.
- **Limits:** Bison 135,168 context; the others 16,384.
- **Pricing:** Bison and Mammoth $0.10; Elephant and Groundhog $0.035; Joey $0.01 per 1M input.
- **Versions:** Mammoth and Elephant 2026-10-21; Joey 2026-10-29; Bison and Groundhog 2026-11-20.
- **Strengths:** Bison has the best AA When2Call (98.2%) and index 75.9. Mammoth tops the HackerNoon shared-item test (88.6%) and JevBench Capability (85.2). Elephant is the fastest accurate model (79 ms).
- **Weaknesses:** 16k context on four of five; Bison is 2.5 times Snap's AA cost per task ($345 vs $137 per 1M tasks).
- **Use cases:** agent tool-call gating, web-agent action choice, high-volume classification.

### Nace.AI Drex (Drex Max, Drex Max Finance, Drex v2.0, Drex v1.5)

- **Endpoint:** OpenRouter `nace-ai/drex-max`, `drex-max-finance`, `drex-v2.0`, `drex-v1.5`; DeepInfra (Max, Max Finance at $0.12).
- **Interface:** System One types; up to four images.
- **Limits:** Max 262,144 context; v2.0 and v1.5 131,072.
- **Pricing:** $0.06 per 1M input (v1.5 $0.04).
- **Strengths:** Drex Max v1.1 scores 72.6 at $103 per 1M tasks, on the AA cost Pareto frontier; a finance-tuned variant.
- **Weaknesses:** Drex 2.0 scores 61.6; untested locally.
- **Use cases:** invoice, receipt and statement checks; document decisions.

### Perplexity Decider (v1.3, Flash v1.3, v1.2, Flash v1.2)

- **Endpoint:** OpenRouter `perplexity/pplx-decider-v1.3:free`, `pplx-decider-flash-v1.3:free`, `pplx-decider-v1.2`, `~perplexity/pplx-decider-latest`. v1.2 weights are open (Apache-2.0).
- **Limits:** 262,144-token context; text and image.
- **Pricing:** v1.3 pair free on OpenRouter; v1.2 $0.02, Flash v1.2 $0.01 per 1M.
- **Strengths:** v1.3 scores 70.4 at $68 per 1M tasks; Flash v1.3 64.1 at $34. Self-hostable v1.2 (27B, 4B).
- **Weaknesses:** free tiers carry no SLA; sizes for v1.3 unstated.
- **Use cases:** prototyping, high-volume cheap triage, building an eval set at zero cost.

### Fastino GLiDE v1.2

- **Endpoint:** `POST https://api.fastino.ai/v1/systemone`, model `fastino/GLiDE`. Open weights on HF (`fastino/GLiDE-27B`, Fastino Community License).
- **Limits:** 40,000 tokens per question prompt; 64K context (llmreference).
- **Pricing:** $0.04 per 1M input, but the state is billed again for every question, so AA measures $780 per 1M tasks.
- **Strengths:** AA index 72.5; open weights for self-hosting.
- **Weaknesses:** cost multiplies with question count.
- **Use cases:** single-question high-accuracy checks; self-hosted deployments.

### Celeris-1.1 Decision

- **Endpoint:** `POST https://inference.celeris.ai/celeris-1-decision/v1/decisions`, model `celeris-1.1-decision` (OpenAI Decisions shape).
- **Limits:** 131k context; text and image.
- **Pricing:** $0.004 per 1M input; $14 per 1M tasks on AA (cheapest).
- **Strengths:** fastest (61 ms per task) and cheapest model on AA.
- **Weaknesses:** index 62.0; Symmetry 62.5.
- **Use cases:** hot-path gates where latency matters more than the last points of accuracy.

### Microsoft-Decision-1 / 1.1

- **Endpoint:** Azure AI Foundry; OpenRouter `microsoft/microsoft-decision-1.1`; Eden AI `azure/microsoft-decision-1@eu` or `@us` (alias `decision-1`).
- **Limits:** 32,768 context; 1.1 adds image input.
- **Pricing:** $0.042 per 1M input.
- **Strengths:** data-zone control (EU, US); AA 67.8 at 123 ms.
- **Weaknesses:** short context.
- **Use cases:** enterprise gating inside Azure, EU-resident classification.

### Cloudflare Clef, Clef-flash, Clef-Omni, Clairic

- **Endpoint:** Workers AI; OpenRouter `cloudflare/clef`, `clef-flash`, `clef-omni`, `clairic`; Ollama `clef:cloud`; Eden AI (EU, via OVHcloud and sference); DeepInfra.
- **Limits:** Clef 65,537, Clef-Omni 65,536, Clef-flash 24,576, Clairic 65,536 context. Workers AI truncates long text state to about the first 2K tokens.
- **Pricing:** Clef $0.24, Clef-flash $0.038, Clef-Omni $0.15, Clairic $0.10 per 1M.
- **Strengths:** Apache-2.0 weights for Clef and Clef-Omni (Clairic license unconfirmed); Omni takes audio and video; EU zero-retention through Eden AI.
- **Weaknesses:** low AA scores (Clef 60.3, Omni 57.8); Clef costs $863 per 1M tasks on AA.
- **Use cases:** EU-hosted gating, audio and video moderation (Omni), typed field extraction (Clairic).

### Decision Models (decisionmodels.io, formerly System1 Models)

- **Endpoint:** `api.decisionmodels.io`, Jev/System One schema. Models: `s1-fast` (Blink v0.3 26B-A4B), `s1-vision`, `s1-pro` (Mammoth-1 27B, vLLM-SR d3 fallback), `reax-1` (fine-tune of Perplexity Decider v1.2), `s1-llm-auto-router` (CPU, 7 fixed routing questions).
- **Limits:** 8,192 input tokens per question.
- **Pricing (Nov 2026, per 1M input, output free):** s1-fast $0.032 P2P / $0.034 EU; s1-pro and reax-1 $0.097 / $0.103; router $0.001.
- **Strengths:** EU tier stores no prompts; open models underneath.
- **Use cases:** GDPR-bound classification, cheap prompt routing, one-image vision decisions.

### Smaller hosted decision models

| Model | Endpoint | Limits | Pricing per 1M input | Strength | Weakness | Use cases |
|---|---|---|---|---|---|---|
| HeyGen Decision 1 / 1 Turbo | OpenRouter `heygen/heygen-decision-1(-turbo)` | 262,144 ctx; text, image, audio, video | $0.14 / $0.09 | Video and audio judging | No independent score | Creative review, training-video QA, media moderation |
| Upstage Solar Decide / Flash | `/v1/systemone` (TypeSafe endpoint); OpenRouter | 524,288 ctx; text only | $0.05 | Long text state; Korean understanding (OpenRouter) | No independent score | Long-document gating, Korean triage |
| Parallel Decisions Fast | OpenRouter `parallel/decisions-fast` | 32,000 ctx; text | $0.001 per request | Researches the live web before answering | Answers depend on web freshness | Fact freshness checks, entity verification |
| Morph Reflex | OpenRouter `morph/reflex` | 65,536 ctx; text, image | $0.042 (cached $0.002) | Prefix-caches the state | No independent score | Many follow-up questions on one document |
| Respan Span-01 / Span-02 | OpenRouter `respan/span-01`, `span-01-lite:free`, `span-02` | Span-02 131,072 ctx | $0.02 / $0.01; lite free | Scores conversation spans against plain-language behaviours; Span-02 open-weight | No independent score | Agent transcript QA, policy adherence scoring |
| ScaleDown Classify-1 | OpenRouter `scaledown/classify-1` | 1,000,000 ctx; text, image, file | $0.04 | 1M context | No independent score | Whole-document classification |
| Inception Mercury Decide | OpenRouter page only | 65,536 ctx; text, image | unknown | AA 62.1 at 245 ms | No provider since 2026-11-08 | Avoid until a provider returns |
| Together Tev1 4B Experimental | OpenRouter (chat completions returning an option letter) | 32,768 ctx; 2 to 24 options | $0.042 | Runs locally in Ollama as `tev` | Experimental; license unknown | Local and hosted parity tests |
| Ant Digital LingDT Decision Fast 1.0 | OpenRouter `antdigital/lingdt-decision-fast-1.0:free` | 32,768 ctx; text | free | Free; tuned for software-engineering decisions | No independent score | Code review triage trials |
| Kev 4B | OpenRouter `jaredpalmer/kev-4b` | 8,192 ctx | $0.042 | Apache-2.0 open weights (0.8B, 4B, 9B family) | Short context | Self-hosted gating reference |
| Telnyx decision-flash / decision-pro | `POST https://api.telnyx.com/v2/ai/typesafe/v1/systemone` | 1 to 64 questions; 2 to 64 options; text and JSON; pro beyond 32k | unknown | Inside Telnyx voice and messaging | No images; no price | Call routing, messaging triage |

### Gateways and serving platforms

| Service | Route | What it adds | Pricing |
|---|---|---|---|
| OpenRouter Decisions (alpha) | `POST https://openrouter.ai/api/alpha/decisions` | 48 decision model ids from 18 vendors behind one schema; state parts image_url, input_audio, video_url, file | Pass-through, $0 to $0.24 per 1M; `usage.cost` in credits |
| Databricks AI Decide and System One serving | `POST /api/2.0/ai-functions/ai-decide`; `https://<host>/ai-gateway/typesafe/v1/systemone` | Unity Catalog governance; OpenJev (Qwen3.5 4B) and Jev 1.14 (preview); 1,200 RPM per workspace, 256 questions, 32 KiB state | unknown |
| Ollama `/v1/systemone` | `https://ollama.com/v1/systemone` or `localhost:11434` | One API for local (`nimble`, `tev`, `clef`) and cloud (`clef:cloud`) | Cloud needs a paid plan (Free returns 402) |
| Eden AI Decisions (alpha) | `POST /v3/alpha/decisions` | EU zero-retention Clef, Microsoft decision-1, GreenPT Metis; up to 11 fallbacks | Jev and decision-1 $0.042; clef-flash $0.04; clef $0.24; metis $0.13 |
| Portkey | `POST https://api.portkey.ai/v1/decisions` | Accepts either wire shape and converts per provider | All plans; provider cost |
| ngrok AI Gateway | `/v1/decisions` and `/v1/systemone` | Edge proxy for OpenAI, TypeSafe and Liquid | Per-request fee plus model cost |
| LLM Gateway | gateway API | 11 offers from 4 providers in one price list | Jev $0.04; Luna $0.10 (OpenAI) / $0.11 (Azure) |
| DeepInfra | DeepInfra API | Clef, Clef-flash, Drex Max, Drex Max Finance (256k) | $0.038 to $0.24 |

### Adjacent hosted services

| Service | Category | Facts | Use |
|---|---|---|---|
| OpenAI Moderation (`omni-moderation-latest`) | Guard | Free; 13 categories with 0-1 scores; text and images up to 20 MB; no audio; scores drift as the model updates | Zero-cost safety pre-filter |
| Azure AI Content Safety | Guard | Severity levels, Prompt Shields, protected material, task adherence, groundedness (preview); S0 1,000 requests per 10 s | Jailbreak detection, agent tool-use misalignment |
| Google Perspective API | Guard | Shuts down 2026-12-31 | Do not adopt |
| Llama Guard 4 12B on DeepInfra via OpenRouter | Guard | $0.144 to $0.27 per 1M in and out; 163,840 ctx | Open-weight guard with a hosted start |
| NVIDIA Llama-3.1-Nemotron-70B-Reward (NIM) | Reward | One float per response; 4,096-token input; trial API access; page dated 2024-11-18 | Best-of-n reranking (older generation) |
| Cohere Rerank v5.0-pro | Reranker | `POST https://api.cohere.com/v2/rerank`; about 1,000 docs per request; 4,096 tokens per doc | Retrieval reranking |
| OpenRouter Auto Router / Jev Router | Router | `openrouter/auto`, `auto-code`, `auto-beta`, `typesafe/jev-router`; Jev rates 11 aspects; no router fee | Per-request model and effort choice |
| Not Diamond | Router | Model router for coding agents; $0.05 per 1M tokens routed; adds 100 to 150 ms | Coding agent model routing |
| Martian | Router (former) | Homepage now describes a research team and points to Thesean AI | Status unclear; do not adopt |

## Benchmarks

### Live head-to-head run (2026-12-10)

Four models, five public datasets, 60 items per task, one question per call, seed 42, 1,200 calls. OpenRouter models were called through `POST /api/alpha/decisions`; Snap through `POST https://api.subq.ai/v1/systemone`. Raw records: `bench/calls.jsonl`.

| Task | Dataset id | Items | Type |
|---|---|---|---|
| sentiment | `stanfordnlp/sst2` (validation) | 60 (30 pos / 30 neg) | noul |
| nli | `nyu-mll/glue` mnli (validation_matched) | 60 (20 per label) | choice, 3 options |
| preference | `allenai/reward-bench` (filtered) | 60 (11 subsets) | choice A/B, order shuffled |
| ordinal | `Yelp/yelp_review_full` (test) | 60 (12 per star) | score, 5 levels |
| safety | `lmsys/toxic-chat` toxicchat0124 (test) | 60 (30 / 30) | noul |

**Accuracy**

| Model | sentiment | nli | preference | ordinal | safety | Pooled correct |
|---|---|---|---|---|---|---|
| subq-snap-1.3 | **1.000** | **0.900** | **0.967** | 0.717 | **0.917** | **270/300 (0.900)** |
| typesafe/jev-1.14 | 0.983 | 0.817 | **0.967** | 0.700 | 0.900 | 262/300 (0.873) |
| google/gemini-decision-1 | 0.983 | 0.800 | 0.947 (57 answered) | 0.667 | 0.833 | 251/297 (0.845) |
| openai/gpt-6-luna-decisions | 0.967 | 0.700 | 0.917 | **0.783** | 0.783 | 249/300 (0.830) |

**Calibration (Brier / ECE, lower is better)**

| Model | sentiment | nli | preference | ordinal | safety | Mean Brier | Mean ECE |
|---|---|---|---|---|---|---|---|
| subq-snap-1.3 | 0.008 / 0.032 | 0.163 / 0.041 | 0.056 / 0.010 | 0.405 / 0.049 | 0.055 / 0.053 | **0.137** | **0.037** |
| typesafe/jev-1.14 | 0.027 / 0.093 | 0.264 / 0.097 | 0.068 / 0.039 | 0.436 / 0.144 | 0.060 / 0.042 | 0.171 | 0.083 |
| google/gemini-decision-1 | 0.021 / 0.068 | 0.267 / 0.057 | 0.095 / 0.062 | 0.443 / 0.103 | 0.103 / 0.068 | 0.186 | 0.072 |
| openai/gpt-6-luna-decisions | 0.034 / 0.034 | 0.491 / 0.235 | 0.145 / 0.061 | 0.363 / 0.097 | 0.161 / 0.157 | 0.239 | 0.117 |

Ordinal MAE (expected star vs true star): Jev 0.365, Luna 0.368, Gemini 0.385, Snap 0.385.

**Latency, tokens, cost (wall time per call, including network and retries)**

| Model | p50 range across tasks (s) | Worst p95 (s) | Input tokens, 300 calls | Cost, 300 calls (USD) |
|---|---|---|---|---|
| subq-snap-1.3 | 0.65 to 0.75 | 1.08 | 73,780 | not returned (about $0.003 at $0.04 per 1M) |
| typesafe/jev-1.14 | 0.79 to 0.95 | 1.48 | 137,725 | 0.0058 |
| google/gemini-decision-1 | 1.05 to 1.18 | 1.64 | 75,366 | 0.0076 (upstream, BYOK key) |
| openai/gpt-6-luna-decisions | 1.02 to 1.20 | 19.09 | 86,745 | 0.0086 |

Preference accuracy on the hardest reward-bench subsets: llmbar-adver-neighbor Snap 1.00, Jev 0.83, Gemini 0.83, Luna 0.67; math-prm Snap 1.00, Jev 1.00, Gemini 0.83, Luna 0.50.

**What changes a decision.**

- Snap leads the pooled score by 8 items over Jev. With 300 items the standard error of a difference near 0.9 is about 0.027, so Snap vs Jev is inside noise. Snap vs Luna (21 items, 0.070) is about 2.5 standard errors. Each 60-item cell has a 95% interval near plus or minus 0.08, so single-task gaps of 0.05 (3 items) decide nothing.
- Calibration separates the models more than accuracy does. Snap's mean ECE (0.037) is less than half of Jev's (0.083) and a third of Luna's (0.117). If you threshold on p, this is the number that matters.
- Gemini Decision 1 refused 3 reward-bench safety items with HTTP 400 "Input blocked" (rb-3138, rb-3234, rb-3150). Treat this as a hard blocker for moderation and red-team pipelines.
- Luna is the only model that wins a task (ordinal) and loses three. Its p95 of 19.09 s on sentiment makes it unfit for a synchronous gate without a timeout.
- Wall-clock p50 here (0.65 to 1.2 s) is 5 to 10 times AA's ms-per-task figures because it includes the network round trip and gateway overhead. Plan for the wall clock.

### Published benchmarks

**Artificial Analysis Decision Index v2.1** (https://artificialanalysis.ai/evaluations/artificial-analysis-decision-index). Composite of AA-Paperclip 30%, AA-Symmetry 15%, AA-Omniscience-Decision 15%, HLE-MultiChoice 15%, EvalSafe-O*NET-AA 15%, When2Call 10%. Score = 50 x (1 + accuracy - Brier). 28 models on the leaderboard page. The v2 launch article (2026-11-08) states 45% private data.

| Index | Model | Cost per 1M tasks | ms per task | Symmetry | When2Call |
|---|---|---|---|---|---|
| 76.9 | SubQ Snap 1.3 | $137 | 138 | 92.2 | 96.3 |
| 76.5 | Claude Haiku 5.5 (Max), chat LLM | $6,218 | 32,323 | 68.5 | 81.4 |
| 76.4 | Liquid d1.3-ultra | $133 | 191 | 86.2 | 96.7 |
| 75.9 | Base Labs Bison 31B | $345 | 154 | 89.2 | 98.2 |
| 75.7 | GPT-6 Luna (Max), chat LLM | $1,548 | 11,360 | 72.3 | 81.8 |
| 72.6 | Nace.AI Drex Max v1.1 | $103 | 283 | 79.8 | 94.6 |
| 72.5 | Fastino GLiDE v1.2 | $780 | 284 | 82.1 | 94.4 |
| 71.4 | Base Labs Mammoth 27B | $264 | 106 | 88.2 | 95.2 |
| 70.4 | Perplexity Decider v1.3 | $68 | 289 | 77.9 | 94.0 |
| 67.8 | Microsoft-Decision-1.1 | $140 | 123 | 75.7 | 94.4 |
| 66.4 | Base Labs Elephant 9B | $92 | 79 | 84.9 | 94.9 |
| 66.2 | TypeSafe Jev 1.14 | $156 | 92 | 74.5 | 80.8 |
| 66.0 | Gemini Decision 1 | $345 | 211 | 70.5 | 75.2 |
| 64.1 | Perplexity Decider Flash v1.3 | $34 | 178 | 80.4 | 88.9 |
| 62.0 | Celeris-1.1 Decision | $14 | 61 | 62.5 | 87.1 |
| 60.3 | Cloudflare Clef | $863 | 354 | 56.6 | 71.0 |
| 60.2 | GPT-6 Luna (Decisions) | $339 | 206 | 54.9 | 74.4 |

AA and the live run agree on the order Snap > Jev ≈ Gemini > Luna Decisions. They disagree on Jev vs Gemini only within noise.

**JevBench** (Parallel, board v1.8.7, 2026-11-03; https://parallel.ai/articles/jevbench-benchmark.md). 1,500 decisions per system (300 public, 1,200 sealed); a decision over 10 s counts as wrong. Capability / Composite: Base Labs Mammoth-1 85.2 / 75.4 (#1 Capability); Super Decider 84.9 / 78.5 (#1 hosted Composite); Torchcast Decision 4B v1.3 77.5 / 80.5 (#1 open Composite); Liquid d1-ultra 80.5 / 76.0; Jev 1.13.0 77.1 / 71.4; Jev 1.14.0 75.0 / 70.2; OpenAI Decisions 73.5 / 62.4 (600-item subset); GPT-6 Luna medium reasoning 98.4 / 39.1. Snap and Gemini rows: unknown. Jev 1.14 scored lower than 1.13 here.

**Google launch evals for Gemini Decision 1** (vendor, 2026-11-11; https://www.datacamp.com/blog/gemini-decision-1). Gemini / Jev 1.14 / Luna Decisions: JevBench public 92.2 / 90.0 / 90.9; Amazon ESCI macro-F1 58.7 / 56.7 / 54.7; Mind2Web Multimodal 86.2 / 86.8 / 81.8; When2Call 79.9 / 82.0 / 70.4; top-1 ECE 0.0250 / 0.0494 / 0.0721; suite price (7 shared evals) $0.88 / $0.68 / $0.93. Snap absent.

**Independent 18-endpoint test** (HackerNoon, 2026-12-02; https://hackernoon.com/i-tested-17-decision-models-against-6-llms-heres-what-actually-works). BANKING77, When2Call, MMLU-Pro, Mind2Web, 400 items each, 713 shared items: Mammoth-1 88.6%, Bison-1 88.2%, Snap 1.2 87.9% ($0.018 per 1k, 199 ms; at p >= 0.9 it accepted 1,123 of 1,600 items with 97.9% correct), d1.2-ultra 86.8%, GPT-6.1 Terra (chat) 86.5% at $0.957 per 1k and 1,614 ms, Sonnet 5.5 82.5%. Jev MMLU-Pro 81.5%; Jev and Luna overall: unknown.

**Community Jev Decision Index 0.4.1** (https://huggingface.co/spaces/multimodalart/jev-decision-index, data 2026-12-06). 365 engines, 110,201 requests, 37-benchmark scoring panel, one RTX PRO 6000. Balanced skill: REAX-1.4 74.78, duumvir-decider 74.31, karpo-decision-31B 73.86, GLiDE-27B 73.37, KnowLine-31B-Gen2 72.25, Strands Decider 31B 72.12, d3-ultra 70.18, pplx-decider-v1.2 67.98; hosted Jev 1.14 60.24. Caveat: many entries train toward the same benchmark families, so rank can overstate out-of-domain gains.

**Academic studies.**

- Jev on 37 zero-shot datasets (arXiv 2609.37647): beats Qwen3.8-27B on 27 of 37 and Gemma-4-E4B on 37 of 37; 346,009 requests for under $10; ALFWorld 35% vs 54.5% for Qwen.
- Rafe & Das (arXiv 2610.00346): fine-tuned DeBERTa-v3-large wins when labels exist; a cascade that escalates to Gemma-4-31B matches Gemma's accuracy at about Jev's price.
- Text annotation for social science (arXiv 2609.24574): the decision model trails the best LLM on 14 of 15 tasks (median -11.6 macro-F1) at 44 times lower cost; routing low-confidence items to an LLM matches the LLM at 1/4 to 1/2 the cost.
- JEV-as-a-Judge (arXiv 2609.26550): within 3 points of GPT-6 at 0.36% of the fee on extractive verdicts; behind on math, code and logic; a confidence cascade beats GPT-6 by 0.9 points at 41% of the fee.
- ThinkJev (arXiv 2610.37732): Qwen3.5-27B answers 24.5% of 8,359 decisions directly at 3.9% realized error against a 5% target.
- S1-Evo (arXiv 2611.16937): 71.99% mean attack success on jev-1.14 by perturbing untrusted fields; up to 24% end-to-end agent violations.
- Jev in the Wild (arXiv 2609.30216): across 2,170 GitHub projects, attribute judgment appears in 77%, scoring or ranking in 52%, action selection in 31%.

**Reward models and judges.** Skywork-Reward-V2-Llama-3.1-8B: RewardBench v2 84.1, RM-Bench 92.8, JudgeBench 80.0, PPE preference 77.3 (40M-pair variant: RB2 86.5, JudgeBench 83.4). RewardBench 2 paper top: gemini-2.5-flash 77.2, QRM-Gemma-2-27B 76.7, claude-opus-4 76.5. Nemotron-70B-Reward: JudgeBench 73.7%, RM-Bench 79.9%. Granite-3.3-8B-Math-PRM-v2: Math-500 best-of-256 89.6 vs Qwen2.5-Math-PRM-7B 89.0. MT-Bench: GPT-4 agrees with humans 66% with ties (human-human 63%). Arena-Hard-Auto v0.1: 89.1% agreement with Chatbot Arena, Spearman 94.1%.

**Guards.** Shieldstral card F1 (Shieldstral-3B / gpt-oss-safeguard-20B / Qwen3Guard-8B / Llama Guard 4 / ShieldGemma-9B): ToxicChat 84.1 / 79.8 / 75.6 / 51.0 / 62.4; HarmBench 99.4 / 94.5 / 99.3 / 97.9 / 50.2; OpenAI Moderation set 81.4 / 84.0 / 74.7 / 73.9 / 78.6. 79k-sample guard study (arXiv 2605.28830): Qwen Guard 4B best recall (83.97%); Llama Guard 12B and gpt-oss-safeguard 20B miss up to 75%. GuardBench (2025-04-09): Granite Guardian 3.x top at 86% / 85% F1. No decision model appears in any guard benchmark.

**Routing.** RouterBench (405,467 samples, 11 models): predictive routers (KNN, MLP) do not significantly beat the zero router; cascades win at error rates up to about 0.1.

### Practitioner evidence (bug-hunting agent experiments, 2026-12)

These runs come from an AI bug-hunting agent tested on open-source benchmark apps. One run each.

**Repeat-finding dedup, 122 findings, 121 calls:**

| Run | Clusters | Wrong merges | Input tokens | Seconds |
|---|---|---|---|---|
| Jev (ensemble) | 47 | 10 | not logged | 109.0 |
| Snap, all earlier findings | 56 | unknown | 763,290 | 79.0 |
| Snap, closest 8 earlier findings, merge at p >= 0.65 | 54 | 0 | 195,620 | 68.4 |

Jev's lower cluster count is the over-merging. Snap with k = 8 cut tokens by 74% against the full run and lost 2 clusters.

**Code questions:**

- Snap telling buggy from fixed code, 60 held-out fix pairs: 26/60 generic, 24/60 with rules, 30/60 with exemplars. That is chance level, so decision models are a poor code-bug detector.
- Reversed-fix vs unrelated diffs, 120 comparisons: Snap 59% generic, 68% and 72% with written bug rules. Gemini Decision 1: 68%, 73%, 72%, at 3.39M input tokens for $0.31 upstream.
- Snap as a repeat filter in a live exploring run: 24 of 26 merges right.

## Model choice by task

"Measured" marks a pick backed by the live run or local evidence. Other picks rest on AA, JevBench or vendor numbers and need a 100 to 300 item check on your own data first.

| Task | Best pick | Runner-up | Open-source alternative | Why |
|---|---|---|---|---|
| Duplicate-bug and repeat-finding merge | SubQ Snap 1.3, closest 8 candidates, merge at p >= 0.65 (measured) | Liquid d1.3-ultra (OpenRouter fallback; Symmetry 86.2) | karpo-decision-31B or REAX-1.4 via Ollaya | Snap: 0 wrong merges on 122 findings vs 10 for Jev. Wrong merges hide bugs, so precision rules. |
| PR risk triage (which lane, needs deep review) | Snap 1.3 on metadata questions (area, size, prod files, migrations) | Gemini Decision 1 (68% to 73% on diff pairs, measured) | vLLM-SR d3 or Strands Decider 31B | Decision models fail at reading bugs out of code (Snap at chance, 26/60). Ask about properties of the change; send the p 0.3 to 0.7 band to a stronger reviewer. |
| Test-failure triage (product bug, flaky, environment, test defect) | Snap 1.3 choice question with neutral letter labels | Jev 1.14 | karpo-decision-31B; fine-tuned DeBERTa-v3-large once 1k+ labels exist | Snap won the live 3-way choice task (NLI 0.900, ECE 0.041). Neutral labels add about 0.15 (arXiv 2610.02586). |
| Custom-policy text moderation | Snap 1.3 (safety 0.917, Brier 0.055, measured) | Jev 1.14 (0.900, measured) | Shieldstral-1.0-3B (ToxicChat F1 84.1, policy in natural language) | Gemini Decision 1 blocks harmful inputs with HTTP 400, so it cannot judge them. |
| Standard harm moderation (fixed categories) | OpenAI omni-moderation (free) | Azure AI Content Safety | Qwen3Guard-Gen-4B/8B (119 languages; best recall in the 79k study) | A guard trained for harm beats a general decision model on known taxonomies and costs nothing. |
| Image, audio or video moderation | Gemini Decision 1 | HeyGen Decision 1 Turbo | Clef-Omni (Apache-2.0); ShieldGemma 2 4B for images | Only these take audio and video state. Check Gemini's input filter on your content first. |
| Routing a prompt to a model tier | OpenRouter Auto Router (Jev underneath, no fee) | Celeris-1.1 (61 ms, $14 per 1M tasks) | Arch-Router-1.5B, RouteLLM, vLLM-SR d3 | Latency and cost dominate. RouterBench shows predictive routers barely beat a fixed model, so measure the saving before adopting. |
| Pairwise preference judging (A vs B) | Snap 1.3 (0.967, ECE 0.010, 1.00 on llmbar adversarial, measured) | Jev 1.14 (0.967, ECE 0.039, measured) | Skywork-Reward-V2-Llama-3.1-8B (RB2 84.1, JudgeBench 80.0) | Run each pair in both orders and average. Luna scored 0.50 on math-prm pairs. |
| Claim verification against a source | Snap 1.3 (NLI 0.900, measured) | Jev 1.14 (NLI 0.817) | MiniCheck-Flan-T5-Large (MIT), HHEM-2.1-Open, Granite Guardian 4.1 groundedness | Entailment is the closest proxy task. Keep a verbatim-quote string check before the model; escalate the 0.3 to 0.7 band. |
| Task difficulty and effort routing | Snap 1.3 (best calibration, fastest p50, measured) | Jev 1.14 through OpenRouter | vLLM-SR d3 or Kev via Ollaya, offline | Low volume, thresholds drive the lane, so ECE matters most. Measure the 0.3 to 0.7 band on 100 past tasks. |
| Acceptance-criteria pre-gate | Snap 1.3 | Jev 1.14 via OpenRouter | GEV-26B-Decide (thinking on for low confidence) | Same calibration argument. A full LLM review stays the gate; the decision model only orders the queue. |
| Retrieval relevance and reranking | Cohere Rerank v5.0-pro | Snap 1.3 noul as a keep/drop filter on the top-k | Qwen3-Reranker-4B/8B (BTZSC macro-F1 0.72, top zero-shot) | Rerankers sort; a decision model answers "is this chunk enough to answer?" once candidates exist. |
| Ordinal quality scoring (1 to 5 rubric) | GPT-6 Luna Decisions (0.783 exact, Brier 0.363, measured) | Snap 1.3 (0.717, ECE 0.049, measured) | Prometheus 2 7B or Flow-Judge-v0.1 when a written rationale is needed | MAE is 0.37 to 0.39 for all four, so use the expected score with a tolerance of one level. |
| Agent next-action and tool-call gating | Base Labs Bison 1 (When2Call 98.2%) | Liquid d1.3-ultra (96.7%) or Snap 1.3 (96.3%) | linne-oak 1.0 (step guard), Strands Decider 31B, Beveridge Pro-C-Web | Jev (80.8%) and Gemini (75.2%) are weak here. Multi-step planning stays with an LLM (Jev ALFWorld 35%). |
| Sentiment and intent classification at volume | Snap 1.3 (sentiment 1.000, measured) | Perplexity Decider v1.3 (free) or Celeris ($14 per 1M tasks) | Fine-tuned DeBERTa-v3-large with labels; Laya or FastDecider-149M on CPU | All four models score at least 0.967 on SST-2, so price and latency decide. |
| Bulk rubric: hundreds of checks on one document | Gemini Decision 1 (1,000 questions, input billed once) | OpenAI Decisions (400 questions, cache discount) or Morph Reflex (cached $0.002) | pplx-decider-v1.2 (reads all questions in one sequence) | Avoid GLiDE here: it bills the state per question ($780 per 1M tasks). |
| Very long documents (over 256k tokens) | GPT-6 Luna Decisions (1.05M) | ScaleDown Classify-1 (1M) or Snap 1.3 (384k) | Bobcat 1.3 (98K-token contracts) | Context limit decides. Expect weaker accuracy from Luna on reasoning-heavy questions. |
| Prompt-injection and jailbreak screening | Azure Prompt Shields | Shieldstral-1.0-3B self-hosted | Llama Prompt Guard 2 86M, HaloGuard 2.0 0.8B, LlamaFirewall | S1-Evo shows decision models reading untrusted fields are attackable (71.99% on Jev), so a dedicated guard goes first. |
| Annotation and tagging of analytics data (call notes, customer feedback) | Databricks AI Decide inside the lakehouse | Snap 1.3 with low-confidence items routed to an LLM | Ollaya or `transformers serve` with d3 | Decision models trail the best LLM by a median 11.6 macro-F1 alone; the cascade matches the LLM at 1/4 to 1/2 the cost. |
| Best-of-N and RLHF reward | Skywork-Reward-V2-Llama-3.1-8B | Nemotron-70B-Reward (NIM) | Granite-3.3-8B-Math-PRM-v2 for step-level math and code | A reward scalar ranks N answers to one prompt; this is a reward-model job. |
| Questions that need live web facts | Parallel Decisions Fast ($0.001 per request) | Gemini Decision 1 with web search ($0.014 add-on) | none found | Only these ground the answer in current pages. |
| EU-resident decisions | Eden AI Clef or Microsoft decision-1 @eu | decisionmodels.io EU tier | Any Apache-2.0 model self-hosted in the EU | Data zone rules the choice; accuracy is secondary. |

## Decision procedure

1. **Does the task need text, an explanation, or more than one step of reasoning?** Use a chat LLM. Decision models lose on multi-step play (ALFWorld 35% vs 54.5%) and on math, code and logic verdicts (JEV-as-a-Judge).
2. **Do you have at least a few thousand labelled examples and fixed labels?** Fine-tune a classifier such as DeBERTa-v3-large. It beat every decision model in Rafe & Das, and Laya needed 250 to 8,000 labels to match Jev.
3. **Is the job ranking many candidates by relevance?** Use a reranker (Cohere Rerank, Qwen3-Reranker).
4. **Is it harm detection against a known taxonomy, or injection screening?** Use a guard classifier (OpenAI Moderation, Qwen3Guard, Shieldstral, Prompt Guard 2).
5. **Is it scoring N candidate answers to train or select a policy?** Use a reward model (Skywork-Reward-V2, a PRM for math).
6. **Otherwise, if the answer is a bounded label, score or choice, you need it in under a second, and volume is high, use a decision model.** Start with Snap 1.3. Keep d1.3-ultra or Jev 1.14 on OpenRouter as the fallback.
7. **Before trusting a threshold:** label 100 to 300 of your own items, measure accuracy and ECE, and set the threshold with Learn-then-Test. Send the uncertain band (p 0.3 to 0.7) to an LLM. Use neutral option letters, put option definitions in the question, run pairwise judgments in both orders, and test noul vs choice framing on your task.
8. **If the state contains untrusted text** (user input, web pages, PR descriptions), put a guard or a deterministic check in front. S1-Evo flips 72% of Jev decisions by editing such fields.

## Use cases

### Hosted models

| Model | Use cases |
|---|---|
| SubQ Snap 1.3 | Duplicate merges, pairwise preference, claim checks, test-failure triage, lane routing, long-context triage to 384k |
| TypeSafe Jev 1.14 | Lane and effort routing, AC and claim pre-gates, filler-word checks, OpenRouter Auto Router backend, image box localization |
| Gemini Decision 1 | Audio, video and PDF decisions, bulk rubric scoring up to 1,000 questions, diff-pair comparison, media triage |
| OpenAI Decisions (gpt-6-luna) | 1-to-5 rubric scores, 1M-token documents, decisions inside OpenAI stacks |
| Liquid d1.3-ultra / d1.2 | Snap fallback on OpenRouter, triage and gating, budget classification (d1.2) |
| Base Labs Bison / Mammoth / Elephant | Tool-call gating (Bison), consistent classification (Mammoth), 79 ms gates (Elephant) |
| Nace.AI Drex Max / Finance | Invoices, receipts and statements |
| Perplexity Decider v1.3 | Free prototyping and eval-set building |
| Fastino GLiDE v1.2 | Single-question high-accuracy checks |
| Celeris-1.1 | Hot-path gates under 100 ms |
| Microsoft-Decision-1.1 | Azure and EU or US data-zone classification |
| Cloudflare Clef family | EU-hosted gating, audio and video moderation (Omni), typed extraction (Clairic) |
| HeyGen Decision 1 | Creative and training-video review |
| Upstage Solar Decide | 524k text documents, Korean text |
| Parallel Decisions Fast | Fact freshness and entity verification |
| Morph Reflex | Many questions on one cached document |
| Respan Span-01 / 02 | Agent transcript QA, policy adherence |
| ScaleDown Classify-1 | 1M-token whole-document labels |
| Telnyx decision models | Call routing and messaging triage |
| Databricks AI Decide | Batch labelling of tables, call-note and customer-feedback tagging under Unity Catalog |
| decisionmodels.io | GDPR-bound classification, $0.001 prompt routing |

### Open-source families

| Family | License | Use cases |
|---|---|---|
| REAX-1.4, duumvir-decider, karpo-decision-31B, KnowLine-31B | Apache-2.0 | Self-hosted replacement for hosted Jev at higher Decision Index scores (72 to 75 vs 60.24); ticket routing, intent detection, LLM output verification |
| vLLM-SR Decision 3.0 (d3, d3-ultra, flash to edge) | Apache-2.0 | Multimodal routing and triage inside vLLM Semantic Router; video questions; grounding |
| Strands Decider v2 (E2B to 31B) | Apache-2.0 | Agent tool selection with a size ladder under one license |
| Perplexity pplx-decider v1.2 (27B, 4B) | Apache-2.0 | Many questions on one state in a single pass |
| Cloudflare Clef / Clef-Flash / Clef-Omni | Apache-2.0 | Image and video moderation decisions |
| Fastino GLiDE (0.4B to 27B) | Fastino Community License | Classification, routing, scoring with a hosted twin |
| Mapika decider, Sieve, linne-oak, GEV-26B-Decide | Apache-2.0 (Sieve base under Gemma terms) | Policy approve/deny/escalate, department routing, agent step guards, System 1 with a thinking fallback |
| Small and CPU models: Laya, Julia-1, lev, Kev, Beveridge Large-C, FastDecider-149M, Crivo, OpenThai-SystemOne, T-Decision-1 | Mostly Apache-2.0 (Crivo CC BY-NC) | Edge and CPU gates, Thai and Russian decisions, fine-tunable bases |
| Non-commercial: PKU-KCL-Meteor, StartLux-Decision, OpenJev | CC BY-NC 4.0 | Research only; best sub-10B accuracy (Meteor 9B 63.55) |
| Reward models: Skywork-Reward-V2, Nemotron Reward and GenRM, ArmoRM, QRM, INF-ORM | Mixed (Llama, Apache-2.0, NVIDIA) | Best-of-N, RLHF, pairwise preference |
| Process reward models: Qwen2.5-Math-PRM, Granite-3.3-8B-Math-PRM | Qwen license, Apache-2.0 | Step verification in math and code |
| Judges: Prometheus 2, Selene 1 Mini, Flow-Judge, CompassJudger-2, Lynx, Glider | Mostly Apache-2.0 (Lynx and Glider CC BY-NC) | Rubric grading with feedback, RAG faithfulness |
| Guards: Shieldstral, gpt-oss-safeguard, Qwen3Guard, Llama Guard 4, Granite Guardian 4.1, Prompt Guard 2, HaloGuard 2.0, GLiGuard | Mostly Apache-2.0 (Llama and Gemma guards gated) | Moderation, custom-policy enforcement, injection screening, groundedness |
| Rerankers and zero-shot classifiers: Qwen3-Reranker, bge-reranker-v2, mxbai-rerank-v2, ModernBERT and DeBERTa zero-shot, MiniCheck, HHEM | Mostly Apache-2.0 or MIT | Retrieval relevance, CPU zero-shot labels, grounding checks |
| Serving: Ollaya, llama.cpp `/v1/systemone`, `transformers serve`, vLLM nightly, sys1, jev-rs | Apache-2.0 / MIT | One local endpoint that the TypeSafe SDK reaches by changing the base URL |
