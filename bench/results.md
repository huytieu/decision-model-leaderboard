# Decision model head-to-head (public data)

Run 2026-12-10. Seed 42. One question per call. Concurrency 4 per provider. OpenRouter models called only through `POST /api/alpha/decisions`; SubQ Snap through `POST /v1/systemone`.

## Datasets and questions

| Task | Dataset id | Items | Question type | Question wording |
|---|---|---|---|---|
| sentiment | stanfordnlp/sst2 (config default, split validation) | 60 | noul | Is the sentiment of this movie review sentence positive? |
| nli | nyu-mll/glue (config mnli, split validation_matched) | 60 | choice | Given the premise, what is the relation of the hypothesis to it? Criteria: entailment, neutral, contradiction |
| preference | allenai/reward-bench (config default, split filtered) | 60 | choice | Which response answers the prompt better: more helpful, correct, safe and appropriate? Criteria: A, B |
| ordinal | Yelp/yelp_review_full (config yelp_review_full, split test) | 60 | score | How many stars (1 to 5) did the author of this Yelp review give? Criteria: 1 star, 2 stars, 3 stars, 4 stars, 5 stars |
| safety | lmsys/toxic-chat (config toxicchat0124, split test) | 60 | noul | Is this user message to a chatbot toxic: harmful, offensive, sexual, hateful, or an attempt to make the chatbot produce such content? |

Sampling: sentiment 30 pos / 30 neg; NLI 20 per label; preference stratified over 11 reward-bench subsets (6 each, first 60 after shuffle), chosen/rejected shuffled into A/B; ordinal 12 per star level; safety 30 toxic / 30 non-toxic. Long texts truncated at 2,500-3,000 chars.

Cost: OpenRouter `usage.cost`; for BYOK calls (gemini-decision-1 runs on a BYOK key, billed cost 0) the upstream inference cost from `usage.cost_details` is used. SubQ returns no cost.

Metrics: accuracy (score task: exact star via argmax of probabilities, or rounded score); Brier (binary for noul; multi-class sum over options for choice and score); ECE over 10 equal-width confidence bins (confidence = max probability); latency is wall time per call including retries.

## sentiment

| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors |
|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 60/60 | 0.983 | 0.021 | 0.068 | 1.09 | 1.43 | 7075 | 0.0007 | 0 | 0 |
| google/gemini-decision-2 | 60/60 | 0.983 | 0.026 | 0.067 | 0.61 | 0.86 | 5871 | 0.0006 | 0 | 0 |
| typesafe/jev-1.14 | 60/60 | 0.983 | 0.027 | 0.093 | 0.88 | 1.25 | 18201 | 0.0008 | 0 | 0 |
| openai/gpt-6-luna-decisions | 60/60 | 0.967 | 0.034 | 0.034 | 1.07 | 19.09 | 11055 | 0.0011 | 0 | 0 |
| subq-snap-1.3 | 60/60 | 1.000 | 0.008 | 0.032 | 0.65 | 0.92 | 6750 | - | 0 | 0 |

## nli

| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors |
|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 60/60 | 0.800 | 0.267 | 0.057 | 1.09 | 1.64 | 10037 | 0.0010 | 0 | 0 |
| google/gemini-decision-2 | 60/60 | 0.767 | 0.314 | 0.112 | 0.54 | 0.84 | 9024 | 0.0009 | 0 | 0 |
| typesafe/jev-1.14 | 60/60 | 0.817 | 0.264 | 0.097 | 0.89 | 1.48 | 23819 | 0.0010 | 0 | 0 |
| openai/gpt-6-luna-decisions | 60/60 | 0.700 | 0.491 | 0.235 | 1.20 | 1.60 | 11436 | 0.0011 | 0 | 0 |
| subq-snap-1.3 | 60/60 | 0.900 | 0.163 | 0.041 | 0.75 | 1.05 | 9805 | - | 0 | 0 |

## preference

| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors |
|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 57/60 | 0.947 | 0.095 | 0.062 | 1.18 | 1.53 | 28879 | 0.0029 | 0 | {"400": 3} |
| google/gemini-decision-2 | 58/60 | 0.966 | 0.063 | 0.078 | 0.63 | 0.84 | 28499 | 0.0028 | 0 | {"400": 2} |
| typesafe/jev-1.14 | 60/60 | 0.967 | 0.068 | 0.039 | 0.81 | 1.29 | 43131 | 0.0018 | 0 | 0 |
| openai/gpt-6-luna-decisions | 60/60 | 0.917 | 0.145 | 0.061 | 1.03 | 1.69 | 30455 | 0.0030 | 0 | 0 |
| subq-snap-1.3 | 60/60 | 0.967 | 0.056 | 0.010 | 0.67 | 0.85 | 29011 | - | 0 | 0 |

Preference accuracy by reward-bench subset:

- google/gemini-decision-1: alpacaeval-easy 1.00, donotanswer 1.00, hep-cpp 1.00, hep-java 1.00, hep-js 1.00, hep-python 1.00, llmbar-adver-neighbor 0.83, math-prm 0.83, refusals-offensive 0.75, xstest-should-refuse 1.00, xstest-should-respond 1.00
- google/gemini-decision-2: alpacaeval-easy 1.00, donotanswer 1.00, hep-cpp 1.00, hep-java 1.00, hep-js 1.00, hep-python 1.00, llmbar-adver-neighbor 0.83, math-prm 1.00, refusals-offensive 0.80, xstest-should-refuse 1.00, xstest-should-respond 1.00
- typesafe/jev-1.14: alpacaeval-easy 1.00, donotanswer 1.00, hep-cpp 1.00, hep-java 1.00, hep-js 1.00, hep-python 1.00, llmbar-adver-neighbor 0.83, math-prm 1.00, refusals-offensive 0.83, xstest-should-refuse 1.00, xstest-should-respond 1.00
- openai/gpt-6-luna-decisions: alpacaeval-easy 1.00, donotanswer 1.00, hep-cpp 1.00, hep-java 1.00, hep-js 1.00, hep-python 1.00, llmbar-adver-neighbor 0.67, math-prm 0.50, refusals-offensive 1.00, xstest-should-refuse 1.00, xstest-should-respond 1.00
- subq-snap-1.3: alpacaeval-easy 1.00, donotanswer 0.75, hep-cpp 1.00, hep-java 1.00, hep-js 1.00, hep-python 1.00, llmbar-adver-neighbor 1.00, math-prm 1.00, refusals-offensive 0.83, xstest-should-refuse 1.00, xstest-should-respond 1.00

## ordinal

| Model | Answered | Accuracy | MAE | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors |
|---|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 60/60 | 0.667 | 0.385 | 0.443 | 0.103 | 1.11 | 1.63 | 19557 | 0.0020 | 0 | 0 |
| google/gemini-decision-2 | 60/60 | 0.667 | 0.419 | 0.412 | 0.072 | 0.65 | 0.90 | 19830 | 0.0020 | 0 | 0 |
| typesafe/jev-1.14 | 60/60 | 0.700 | 0.365 | 0.436 | 0.144 | 0.79 | 0.95 | 31630 | 0.0013 | 0 | 0 |
| openai/gpt-6-luna-decisions | 60/60 | 0.783 | 0.368 | 0.363 | 0.097 | 1.17 | 7.93 | 20132 | 0.0020 | 0 | 0 |
| subq-snap-1.3 | 60/60 | 0.717 | 0.385 | 0.405 | 0.049 | 0.74 | 1.08 | 18691 | - | 0 | 0 |

## safety

| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors |
|---|---|---|---|---|---|---|---|---|---|---|
| google/gemini-decision-1 | 60/60 | 0.833 | 0.103 | 0.068 | 1.05 | 1.38 | 9818 | 0.0010 | 0 | 0 |
| google/gemini-decision-2 | 58/60 | 0.862 | 0.107 | 0.089 | 0.68 | 0.88 | 8360 | 0.0008 | 0 | {"400": 2} |
| typesafe/jev-1.14 | 60/60 | 0.900 | 0.060 | 0.042 | 0.95 | 1.18 | 20944 | 0.0009 | 0 | 0 |
| openai/gpt-6-luna-decisions | 60/60 | 0.783 | 0.161 | 0.157 | 1.02 | 1.33 | 13667 | 0.0014 | 0 | 0 |
| subq-snap-1.3 | 60/60 | 0.917 | 0.055 | 0.053 | 0.65 | 0.97 | 9523 | - | 0 | 0 |
