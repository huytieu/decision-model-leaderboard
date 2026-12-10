# machinepulse-ai/karpo-browser

karpo-browser · Browser & OS action · 310 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> A System 1 decision model does the page steps while your agent plans, reads and answers.

From the catalog entry in `data/entries.json`.

## Use case

An agent such as Claude Code or Codex plans and answers while a decision model does the page steps. The model makes one choice per step among numbered page options.

Decision shape: choice.

Source: https://github.com/machinepulse-ai/karpo-browser/blob/main/README.md

## Screenshots

![machinepulse-ai/karpo-browser GitHub card](https://opengraph.githubassets.com/1/machinepulse-ai/karpo-browser)

Source: https://github.com/machinepulse-ai/karpo-browser

## Quickstart

From the README section "Install":

```bash
npm install -g karpo-browser
export SYSTEM1_MODEL=typesafe/jev-1.14   # a decision model on OpenRouter
export SYSTEM1_API_KEY=sk-or-...         # your OpenRouter key
karpo-browser run --url https://en.wikipedia.org/ --goal "Open the Wikipedia article about the Apache License" \
  --value "search=Apache License"
```

Source: https://github.com/machinepulse-ai/karpo-browser/blob/main/README.md

## For coding agents

Runs a browser goal with a decision model and a supplied search value.

```bash
export SYSTEM1_MODEL=typesafe/jev-1.14   # a decision model on OpenRouter
export SYSTEM1_API_KEY=sk-or-...         # your OpenRouter key
karpo-browser run --url https://en.wikipedia.org/ --goal "Open the Wikipedia article about the Apache License" \
  --value "search=Apache License"
```

Source: https://github.com/machinepulse-ai/karpo-browser/blob/main/README.md

## Links

- Repository: https://github.com/machinepulse-ai/karpo-browser
- Catalog entry: https://github.com/machinepulse-ai/karpo-browser
- Fetched: 2026-12-10

[Back to the showcase](README.md)
