# hr98w/jev-visual

jev-visual · Inference engines & runtimes · 339 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Local Jev-like visual inference experiment on Apple Silicon Mac.

From the catalog entry in `data/entries.json`.

## Use case

A developer on an Apple Silicon Mac asks several questions about one image. The model chooses an option, judges yes/no, or scores ordered levels.

Decision shape: choice, yes/no, score.

Source: https://github.com/hr98w/jev-visual/blob/main/README.md

## Screenshots

![Jev-like visual inference overview](https://raw.githubusercontent.com/hr98w/jev-visual/main/docs/images/jev-visual-en.png)

Source: https://github.com/hr98w/jev-visual/blob/main/README.md

## For coding agents

Runs the CLI on a request file with the local Qwen3.5 model.

```bash
jev-visual examples/photo-request.json --model-path .models/Qwen3.5-0.8B-4bit
```

Source: https://github.com/hr98w/jev-visual/blob/main/README.md

## Links

- Repository: https://github.com/hr98w/jev-visual
- Catalog entry: https://github.com/hr98w/jev-visual
- Fetched: 2026-12-10

[Back to the showcase](README.md)
