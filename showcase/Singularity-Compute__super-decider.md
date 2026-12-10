# Singularity-Compute/super-decider

Super Decider · Hosted decision APIs · 19 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Singularity Compute's DiffusionGemma-26B-A4B decision model that thinks only when unsure, hosted and as open weights.

From the catalog entry in `data/entries.json`.

## Use case

A support team sends a shipped-order cancellation request to Super Decider. It returns the next step (refund, return or escalate), whether policy allows cancelling, and an urgency score.

Decision shape: choice, yes/no, score.

Source: https://github.com/Singularity-Compute/super-decider/blob/main/README.md

## Screenshots

![A Super Decider request and its answer with a probability for every option](https://raw.githubusercontent.com/Singularity-Compute/super-decider/main/assets/demo.svg)

Source: https://github.com/Singularity-Compute/super-decider/blob/main/README.md

## Quickstart

From the README section "Run it yourself":

```bash
docker build -t super-decider runtime/
docker run --gpus all -p 8011:8011 -v $PWD/models:/data/models super-decider
curl localhost:8011/v1/systemone -H 'Content-Type: application/json' \
  -d '{"state": "Order 8812 shipped Oct 1; the customer wants to cancel.", "questions": {"allowed": {"type": "noul", "instructions": "Is cancelling allowed?"}}}'
```

Source: https://github.com/Singularity-Compute/super-decider/blob/main/README.md

## For coding agents

Calls the hosted /v1/systemone endpoint with one choice, one yes/no and one score question.

```bash
curl https://llm.a.singularitycompute.com/v1/systemone \
  -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \
  -d '{
    "model": "super-decider",
    "state": "Order 8812 shipped on Oct 1. The customer writes: \"I want to cancel and get my money back.\" Policy: shipped orders cannot be cancelled; they can be returned within 30 days of delivery for a full refund.",
    "questions": {
      "next_step": {"type": "choice", "instructions": "What should support do next?",
                    "criteria": {"refund_now": "Refund without a return", "start_return": "Start a return", "escalate": "Hand over to a human"}},
      "allowed":   {"type": "noul", "instructions": "Is cancelling this order allowed by the policy?"},
      "urgency":   {"type": "score", "instructions": "How urgent is this ticket?", "criteria": ["low", "medium", "high"]}
    }
  }'
```

Source: https://github.com/Singularity-Compute/super-decider/blob/main/README.md

## Links

- Repository: https://github.com/Singularity-Compute/super-decider
- Catalog entry: https://github.com/Singularity-Compute/super-decider
- Homepage: https://singularitycompute.com/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
