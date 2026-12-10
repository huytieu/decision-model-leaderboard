# taeold/djev-run

djev-run · Inference engines & runtimes · 588 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Deploys DiffusionGemma-Jev behind a TypeSafe-compatible API on a Cloud Run GPU with snake, dino and tetris demos wired to the decision endpoint.

From the catalog entry in `data/entries.json`.

## Use case

A developer deploys DiffusionGemma-Jev on a Cloud Run GPU. A support ticket about a twice-declined card is classified as billing, technical or account.

Decision shape: choice.

Source: https://github.com/taeold/djev-run/blob/main/README.md

## Screenshots

![djev snake](https://github.com/user-attachments/assets/2e9a5321-f8a9-4734-b6f2-4d6f47193390)

Source: https://github.com/taeold/djev-run/blob/main/README.md

## For coding agents

Posts a choice question to the deployed /v1/systemone endpoint.

```bash
curl -s https://<your-cloud-run-url>/v1/systemone \
  -H "Content-Type: application/json" \
  -d '{
    "state": "Customer cannot complete checkout; card declined twice.",
    "questions": {
      "category": {
        "type": "choice",
        "instructions": "Classify the support ticket",
        "criteria": ["billing", "technical", "account"]
      }
    }
  }'
```

Source: https://github.com/taeold/djev-run/blob/main/README.md

## Links

- Repository: https://github.com/taeold/djev-run
- Catalog entry: https://github.com/taeold/djev-run
- Fetched: 2026-12-10

[Back to the showcase](README.md)
