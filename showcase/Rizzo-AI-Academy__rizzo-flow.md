# Rizzo-AI-Academy/rizzo-flow

Rizzo Flow · Open decision models · 980 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Local Jev-compatible decisions on Spark-X2.5 through llama.cpp, with uncalibrated probabilities by default.

From the catalog entry in `data/entries.json`.

## Use case

A developer runs Rizzo Flow on a local machine to check whether a support message conveys urgency. It returns a typed probability without generating a token.

Decision shape: yes/no, choice, score.

Source: https://github.com/Rizzo-AI-Academy/rizzo-flow/blob/main/README.md

## Screenshots

![A game of Snake played by Rizzo Flow: on every move the bars show the probability of each direction, about 150 ms per decision](https://raw.githubusercontent.com/Rizzo-AI-Academy/rizzo-flow/main/assets/snake_run.gif)

Source: https://github.com/Rizzo-AI-Academy/rizzo-flow/blob/main/README.md

## Quickstart

From the README section "Quickstart":

```bash
git clone https://github.com/Rizzo-AI-Academy/rizzo-flow && cd rizzo-flow
uv sync --locked          # seconds: four small Python packages
uv run rizzo download     # llama.cpp for this machine + Rizzo Flow 4B Q8_0 (~4.4 GB)
uv run rizzo serve        # → http://127.0.0.1:8017/playground
curl http://127.0.0.1:8017/v1/systemone \
  -H 'Content-Type: application/json' \
  -d '{"state": "Help! My payouts have been failing for 3 days.", "model": "rizzo-latest",
       "questions": {"is_urgent": {"type": "noul", "instructions": "Does this convey urgency?"}}}'
```

Source: https://github.com/Rizzo-AI-Academy/rizzo-flow/blob/main/README.md

## For coding agents

Posts a yes/no urgency question to the local /v1/systemone endpoint.

```bash
curl http://127.0.0.1:8017/v1/systemone \
  -H 'Content-Type: application/json' \
  -d '{"state": "Help! My payouts have been failing for 3 days.", "model": "rizzo-latest",
       "questions": {"is_urgent": {"type": "noul", "instructions": "Does this convey urgency?"}}}'
```

Source: https://github.com/Rizzo-AI-Academy/rizzo-flow/blob/main/README.md

## Links

- Repository: https://github.com/Rizzo-AI-Academy/rizzo-flow
- Catalog entry: https://github.com/Rizzo-AI-Academy/rizzo-flow
- Homepage: https://rizzo-ai-academy.github.io/rizzo-flow/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
