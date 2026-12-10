# lm-sys/RouteLLM

RouteLLM · Classification & routing · 5,757 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Framework for serving and evaluating LLM routers that cut cost while keeping quality.

From the catalog entry in `data/entries.json`.

## Use case

An engineer replaces the OpenAI client with RouteLLM to send simpler queries to a cheaper model. The routers aim to cut cost while keeping quality.

Source: https://github.com/lm-sys/RouteLLM/blob/main/README.md

## Screenshots

![lm-sys/RouteLLM GitHub card](https://opengraph.githubassets.com/1/lm-sys/RouteLLM)

Source: https://github.com/lm-sys/RouteLLM

## Quickstart

From the README section "Installation":

```
pip install "routellm[serve,eval]"
git clone https://github.com/lm-sys/RouteLLM.git
cd RouteLLM
pip install -e .[serve,eval]
```

Source: https://github.com/lm-sys/RouteLLM/blob/main/README.md

## For coding agents

Calls the routed client with the MF router and its calibrated threshold.

```python
response = client.chat.completions.create(
  # This tells RouteLLM to use the MF router with a cost threshold of 0.11593
  model="router-mf-0.11593",
  messages=[
    {"role": "user", "content": "Hello!"}
  ]
```

Source: https://github.com/lm-sys/RouteLLM/blob/main/README.md

## Links

- Repository: https://github.com/lm-sys/RouteLLM
- Catalog entry: https://github.com/lm-sys/RouteLLM
- Fetched: 2026-12-10

[Back to the showcase](README.md)
