# ollaya-dev/ollaya

Ollaya · Inference engines & runtimes · 1,513 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Ollama-style daemon that pulls and serves 29 open decision model families behind a Jev-compatible /v1/systemone API; the TypeSafe SDK works by changing the base URL. CLI, desktop app, Docker, MCP server.

From the catalog entry in `data/entries.json`.

## Use case

A user triages an angry customer email with ollaya. It returns intent, urgency, frustration, refund request and churn risk, each with a probability.

Decision shape: choice, score, yes/no.

Source: https://github.com/ollaya-dev/ollaya/blob/main/README.md

## Screenshots

![Median latency of five-question requests for every model on each GPU and CPU we measured](https://ollaya.dev/data/results/speed.svg)

Source: https://github.com/ollaya-dev/ollaya/blob/main/README.md

## For coding agents

Runs the triage preset on a customer message with a local model.

```sh
ollaya run winnow:e4b --preset triage "Third time this year you've double-charged me. Refund it today or I'm cancelling and moving to a competitor."
```

Source: https://github.com/ollaya-dev/ollaya/blob/main/README.md

## Links

- Repository: https://github.com/ollaya-dev/ollaya
- Catalog entry: https://github.com/ollaya-dev/ollaya
- Homepage: https://ollaya.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
