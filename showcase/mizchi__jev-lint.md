# mizchi/jev-lint

jev-lint (mizchi) · CLI & pipelines · 143 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Lint text in code by jev scorerer.

From the catalog entry in `data/entries.json`.

## Use case

A developer lints code comments and names in a Git working tree. Jev answers a natural-language question with a calibrated probability to decide what a parser cannot.

Source: https://github.com/mizchi/jev-lint/blob/main/README.md

## Screenshots

![mizchi/jev-lint GitHub card](https://opengraph.githubassets.com/1/mizchi/jev-lint)

Source: https://github.com/mizchi/jev-lint

## Quickstart

From the README section "Install":

```bash
npm install --save-dev jev-lint
npx jev-lint init                      # writes .jev-lint.yaml
npx jev-lint check src --dry-run       # what it would ask, and the price. No request.
```

Source: https://github.com/mizchi/jev-lint/blob/main/README.md

## For coding agents

Runs the lint check on tracked files with a TypeSafe key.

```sh
export TYPESAFE_API_KEY='<your-typesafe-key>'
npx -y jev-lint
```

Source: https://github.com/mizchi/jev-lint/blob/main/README.md

## Links

- Repository: https://github.com/mizchi/jev-lint
- Catalog entry: https://github.com/mizchi/jev-lint
- Fetched: 2026-12-10

[Back to the showcase](README.md)
