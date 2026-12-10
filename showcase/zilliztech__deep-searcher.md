# zilliztech/deep-searcher

DeepSearcher search-stopping evaluation · Evaluation & benchmarks · 8,420 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Jev, replayed over shared seven-round search trajectories; includes reproduction code and archived results.

From the catalog entry in `data/entries.json`.

## Use case

A search-agent builder tests whether Jev can decide when to stop search rounds, replacing a DeepSeek reflection call. On 100 sampled 2WikiMultiHopQA queries both policies reach 93.25% Recall@5.

Decision shape: yes/no.

Source: https://github.com/zilliztech/deep-searcher/blob/master/evaluation/jev_stopping/README.md

## Screenshots

![Stopping policy comparison](https://raw.githubusercontent.com/zilliztech/deep-searcher/master/evaluation/jev_stopping/results/deepsearcher-stopping-comparison.png)

Source: https://github.com/zilliztech/deep-searcher/blob/master/evaluation/jev_stopping/README.md

## For coding agents

Replays the stored trajectories and plots the stopping-policy comparison.

```bash
uv run python fetch_artifacts.py
uv run python replay_results.py
uv run python -m unittest test_full100 -v
uv run python plot_comparison.py
```

Source: https://github.com/zilliztech/deep-searcher/blob/master/evaluation/jev_stopping/README.md

## Links

- Repository: https://github.com/zilliztech/deep-searcher
- Catalog entry: https://github.com/zilliztech/deep-searcher/blob/master/evaluation/jev_stopping/README.md
- Homepage: https://zilliztech.github.io/deep-searcher/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
