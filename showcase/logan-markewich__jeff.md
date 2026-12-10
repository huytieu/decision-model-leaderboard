# logan-markewich/jeff

jeff (logan-markewich) · Inference engines & runtimes · 323 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Self-hosted drop-in replacement for TypeSafe Jev powered by GliFormer, exposing native Choice, Score, and Noul decision endpoints without cloud API dependencies.

From the catalog entry in `data/entries.json`.

## Use case

A team self-hosts a drop-in decision API on its own hardware. It picks an option, rates urgency on ordered levels, or gives a probability of yes.

Decision shape: choice, score, yes/no.

Source: https://github.com/logan-markewich/jeff/blob/main/README.md

## Screenshots

![logan-markewich/jeff GitHub card](https://opengraph.githubassets.com/1/logan-markewich/jeff)

Source: https://github.com/logan-markewich/jeff

## Quickstart

From the README section "Quickstart":

```bash
uv sync --extra dev
uv run hf download knowledgator/gliformer-large-v1 --local-dir models/gliformer-large-v1
JEFF_API_KEYS=devkey uv run jeff
```

Source: https://github.com/logan-markewich/jeff/blob/main/README.md

## For coding agents

Sends a typed score question to the local jeff server over curl.

```bash
curl http://localhost:8000/v1/systemone \
  -H 'Authorization: Bearer devkey' \
  -H 'Content-Type: application/json' \
  -d '{
    "state": "The export button crashes in Safari.",
    "model": "jev-latest",
    "questions": {
      "severity": {
        "type": "score",
        "instructions": "How severe?",
```

Source: https://github.com/logan-markewich/jeff/blob/main/README.md

## Links

- Repository: https://github.com/logan-markewich/jeff
- Catalog entry: https://github.com/logan-markewich/jeff
- Fetched: 2026-12-10

[Back to the showcase](README.md)
