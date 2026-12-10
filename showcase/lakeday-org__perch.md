# lakeday-org/perch

Perch · Verification & guardrails · 306 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Semantic code linter that asks Jev about each method with its callers and callees in view, a `Noul` for whether it has a bug, a `Choice` for which kind and which line, and a `Score` for severity.

From the catalog entry in `data/entries.json`.

## Use case

A developer runs perch scan on a repository to find bugs method by method. Jev answers whether a method has a bug, which kind and line, and how severe it is.

Decision shape: yes/no, choice, score.

Source: https://github.com/lakeday-org/perch/blob/main/README.md

## Screenshots

![Known bugs caught on the Greptile benchmark and the cost of a pull request: Greptile 82% at about $1, perch on OpenAI Decisions 76% at $0.007, Cursor Bugbot 58% at about $1.50, GitHub Copilot 54%, CodeRabbit 44% at $1: 3, perch on Jev 44% at $0.003, Graphite 6% at about $2](https://raw.githubusercontent.com/lakeday-org/perch/main/.github/greptile-light.svg)

![Recall on ReviewBench and the cost of a pull request: Laude RevEngine Prime 46.3%, perch on OpenAI Decisions 40.0% at $0.024, then the leaderboard](https://raw.githubusercontent.com/lakeday-org/perch/main/.github/reviewbench-light.svg)

Source: https://github.com/lakeday-org/perch/blob/main/README.md

## Quickstart

From the README section "Getting started":

```sh
npm install -g @lakeday/perch
perch login
perch scan
```

Source: https://github.com/lakeday-org/perch/blob/main/README.md

## For coding agents

Installs perch, signs in, and scans the current repository.

```sh
npm install -g @lakeday/perch
perch login
perch scan
```

Source: https://github.com/lakeday-org/perch/blob/main/README.md

## Links

- Repository: https://github.com/lakeday-org/perch
- Catalog entry: https://github.com/lakeday-org/perch
- Homepage: https://perchscan.com
- Fetched: 2026-12-10

[Back to the showcase](README.md)
