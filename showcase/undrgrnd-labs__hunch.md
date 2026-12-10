# undrgrnd-labs/hunch

hunch · Inference engines & runtimes · 550 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Embedding-based systemone proxy that distills a teacher decision model into vector space, giving decisions without a model call.

From the catalog entry in `data/entries.json`.

## Use case

An agent builder asks hunch whether a tool call failed or an output contains a prompt injection. It answers on CPUs in milliseconds after learning from a slower teacher model.

Source: https://github.com/undrgrnd-labs/hunch/blob/main/README.md

## Screenshots

![tool calls graded by hunch, clef, luna and the costs (hunch is faster and cheaper, luna the slowest and most expensive)](https://raw.githubusercontent.com/undrgrnd-labs/hunch/main/docs/demo/hunch-demo.gif)

![the objects demo naming an orange held up to a webcam, with Clef teaching](https://raw.githubusercontent.com/undrgrnd-labs/hunch/main/docs/demo/objects.png)

![the gestures demo reading a thumbs up and a smile from a webcam](https://raw.githubusercontent.com/undrgrnd-labs/hunch/main/docs/demo/gestures.png)

Source: https://github.com/undrgrnd-labs/hunch/blob/main/README.md

## Quickstart

From the README section "Setup":

```bash
uv sync --all-packages
cd examples && uv run download.py embeddinggemma-2 --yes
```

Source: https://github.com/undrgrnd-labs/hunch/blob/main/README.md

## Links

- Repository: https://github.com/undrgrnd-labs/hunch
- Catalog entry: https://github.com/undrgrnd-labs/hunch
- Homepage: https://tryhunch.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
