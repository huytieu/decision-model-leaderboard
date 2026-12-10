# superagents-lab/jev-search

Jev Search · Scoring & ranking · 566 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Uses Jev Noul judgments on result titles and snippets to rank Search1API results by relevance, with application code merging duplicate URLs and grouping lower-scoring matches separately.

From the catalog entry in `data/entries.json`.

## Use case

A user searches the web in plain language. Jev Noul judgments on result titles and snippets rank the Search1API results, and lower-scoring matches are grouped separately.

Decision shape: yes/no, ranking.

Source: https://github.com/superagents-lab/jev-search/blob/main/README.md

## Screenshots

![Jev Search homepage with model selector](https://raw.githubusercontent.com/superagents-lab/jev-search/main/public/og-home.png)

Source: https://github.com/superagents-lab/jev-search/blob/main/README.md

## For coding agents

Clones the repository and starts the dev server after setting the Search1API and decision provider keys.

```bash
git clone https://github.com/superagents-lab/jev-search.git
cd jev-search
corepack enable
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars
# Set SEARCH1API_API_KEY and at least one decision provider in .dev.vars.
pnpm dev
```

Source: https://github.com/superagents-lab/jev-search/blob/main/README.md

## Links

- Repository: https://github.com/superagents-lab/jev-search
- Catalog entry: https://github.com/superagents-lab/jev-search
- Homepage: https://jev.s1.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
