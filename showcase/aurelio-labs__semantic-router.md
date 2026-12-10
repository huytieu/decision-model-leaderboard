# aurelio-labs/semantic-router

semantic-router · Classification & routing · 4,076 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Embedding-based fast decision layer that routes inputs to routes without an LLM call.

From the catalog entry in `data/entries.json`.

## Use case

A developer needs to guide a chatbot's tool-use choice without waiting for an LLM generation. Semantic Router compares a request to routes in vector space and decides in milliseconds.

Source: https://github.com/aurelio-labs/semantic-router/blob/main/README.md

## Screenshots

![aurelio-labs/semantic-router GitHub card](https://opengraph.githubassets.com/1/aurelio-labs/semantic-router)

Source: https://github.com/aurelio-labs/semantic-router

## Quickstart

From the README section "Quickstart":

```
pip install -qU "semantic-router[fastembed]"
```

Source: https://github.com/aurelio-labs/semantic-router/blob/main/README.md

## For coding agents

Routes a user message to a named route.

```python
router("don't you love politics?").name
```

Source: https://github.com/aurelio-labs/semantic-router/blob/main/README.md

## Links

- Repository: https://github.com/aurelio-labs/semantic-router
- Catalog entry: https://github.com/aurelio-labs/semantic-router
- Homepage: https://www.aurelio.ai/semantic-router
- Fetched: 2026-12-10

[Back to the showcase](README.md)
