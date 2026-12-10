# dzhng/jevgrep

jevgrep (dzhng) · Scoring & ranking · 3,355 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Code search CLI and skill for coding agents: Jev judges relevance across folders, files, and declarations, and `jg` returns files, reading leads, and verbatim excerpts.

From the catalog entry in `data/entries.json`.

## Use case

A coding agent needs to find the right files in an unfamiliar repository. Jev judges relevance across folders, files and declarations, and jg returns files and excerpts.

Source: https://github.com/dzhng/jevgrep/blob/main/README.md

## Screenshots

![Jevgrep workflow: about 30% lower coding-agent cost, with 8 of 10 tasks solved both with and without Jevgrep.](https://raw.githubusercontent.com/dzhng/jevgrep/main/assets/how-it-works.png)

![jevgrep: Same intelligence. About 30% lower cost.](https://raw.githubusercontent.com/dzhng/jevgrep/main/assets/cover.png)

Source: https://github.com/dzhng/jevgrep/blob/main/README.md

## Quickstart

From the README section "Install the agent skill — required for agent setup":

```sh
jg skill
```

Source: https://github.com/dzhng/jevgrep/blob/main/README.md

## For coding agents

Installs jg, authenticates, and asks a question about a repository.

```sh
npm install -g @dzhng/jevgrep
jg auth
jg skill
jg "How are telemetry events recorded and sent?" ./my-project
```

Source: https://github.com/dzhng/jevgrep/blob/main/README.md

## Links

- Repository: https://github.com/dzhng/jevgrep
- Catalog entry: https://github.com/dzhng/jevgrep
- Fetched: 2026-12-10

[Back to the showcase](README.md)
