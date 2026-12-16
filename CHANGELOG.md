# Changelog

## 0.4.4 (2026-12-16)

- Gemini Decision 2 (`google/gemini-decision-2`, released 2026-12-15) is the default OpenRouter model for `ask`, `compare`, `decide()` and the MCP `gemini` alias. `gemini-1` keeps Gemini Decision 1.
- Benchmark: Decision 2 ran on the same text, photo and audio items as the 2026-12-10 run. Text accuracy is about equal to Decision 1; photos 0.975 against 0.925 and spoken words 1.000 against 0.967 (`bench/results.md`, `bench/media/results.md`).
- New `bench/hotdog`: both Gemini versions on 60 COCO photos, one yes/no question and one choice question per call. Page: https://decision.land/hotdog/
- Catalog entry and `data/pricing.json` row for Gemini Decision 2 ($0.10 per 1M input tokens, output free).

## 0.3.0 (2026-12-10)

- `pick_model` takes free-text jobs ("refund emails", "which alerts should page on-call"). It matches against the task catalog, the use cases and the office room items, returns the top 3 with `match_confidence`, and returns `matched: false` with "no measured match" below 0.45.
- Every pick now carries the model id and provider, the endpoint, a curl command and JSON body that match `bench/clients.py`, the response shape (verified against real calls in `bench/calls.jsonl`: results are under `answers.<question key>`), the threshold, measured accuracy with n and a source link, cost per 1M calls, latency p50, an open-source alternative with a link, and an `evidence` flag (`measured` or `vendor numbers`). Missing fields are `null` with a reason, never invented.
- Cost per 1M calls is an estimate: measured mean input tokens times the vendor list price, with the price page and quote. New `data/pricing.json` (checked 2026-12-10): Snap $0.04, Jev $0.042, Gemini Decision 1 $0.10, GPT-6 Luna $0.10 per 1M input tokens, output free. Snap's price comes from subq.ai/snap; it is free until 2026-12-13.
- `benchmark` rows add `input_tokens`, `cost_estimate_usd` and `cost_estimate_per_1m_calls_usd`. `cost_usd` stays the vendor-billed figure (null for SubQ, which returns no cost field).
- New `replay_check` tool and `dml replay "<task>"`: a Python script that replays N of your own inputs through your current LLM and the picked decision model and reports agreement, fallback share and disagreements. The MCP makes no network call.
- `dml pick` prints the full pick and takes `--json`.
- Tests: `npm test` runs unit tests for every tool and golden outputs for 10 queries; CI runs them on every push.
- Ordinal-scoring task gains grading keywords.

## 0.2.0

- Prompt `scan_repo`, `request_service` tool, use-case patterns.
