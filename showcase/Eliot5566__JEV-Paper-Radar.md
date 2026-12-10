# Eliot5566/JEV-Paper-Radar

Paper Radar · CLI & pipelines · 48 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Daily arXiv/bioRxiv radar that asks Jev one Noul per plain-English interest for every new paper, then publishes a must-read page and RSS feed from a fork-and-go GitHub Action.

From the catalog entry in `data/entries.json`.

## Use case

A researcher writes interests in plain English. Paper Radar asks Jev one yes/no question per interest for each new paper and publishes a must-read page and RSS feed.

Decision shape: yes/no.

Source: https://github.com/Eliot5566/JEV-Paper-Radar/blob/main/README.md

## Screenshots

![Paper Radar daily page: 50 papers read, 12 shortlisted, 4 must-read](https://raw.githubusercontent.com/Eliot5566/JEV-Paper-Radar/main/docs/demo.png)

Source: https://github.com/Eliot5566/JEV-Paper-Radar/blob/main/README.md

## Quickstart

From the README section "Quick start":

```toml
   [[interests]]
   id = "agent_eval"
   label = "Agent evaluation"
   text = "Benchmarks or methods for evaluating LLM agents on multi-step tool-use tasks"
```

Source: https://github.com/Eliot5566/JEV-Paper-Radar/blob/main/README.md

## For coding agents

Runs the radar on 50 papers with the Claude backend.

```bash
paper-radar run --backend claude --limit 50
```

Source: https://github.com/Eliot5566/JEV-Paper-Radar/blob/main/README.md

## Links

- Repository: https://github.com/Eliot5566/JEV-Paper-Radar
- Catalog entry: https://github.com/Eliot5566/JEV-Paper-Radar
- Homepage: https://eliot5566.github.io/JEV-Paper-Radar/try/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
