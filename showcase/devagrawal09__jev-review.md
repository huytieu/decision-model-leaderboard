# devagrawal09/jev-review

jev-review · Verification & guardrails · 712 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Staged code-review workflow and local dashboard where Jev gates each review stage before a change advances.

From the catalog entry in `data/entries.json`.

## Use case

A reviewer runs a staged code review on a Git diff or a whole codebase. Jev gates each stage, and thresholds stay in code.

Decision shape: yes/no, choice, score.

Source: https://github.com/devagrawal09/jev-review/blob/main/README.md

## Screenshots

![Jev Review dashboard](https://raw.githubusercontent.com/devagrawal09/jev-review/main/docs/dashboard.png)

Source: https://github.com/devagrawal09/jev-review/blob/main/README.md

## Quickstart

From the README section "Quick Start":

```bash
npm install
cp .env.example .env
# Add TYPESAFE_API_KEY to .env

# Review the current Git diff
npm run review:changes:save -- /path/to/git/repository

# Or scan every non-ignored source file under a scope
npm run review:codebase:save -- /path/to/git/repository-or-package
npm run dashboard
```

Source: https://github.com/devagrawal09/jev-review/blob/main/README.md

## For coding agents

Reviews the current Git diff and opens the local dashboard.

```bash
npm install
cp .env.example .env
# Add TYPESAFE_API_KEY to .env

# Review the current Git diff
npm run review:changes:save -- /path/to/git/repository

# Or scan every non-ignored source file under a scope
npm run review:codebase:save -- /path/to/git/repository-or-package
```

Source: https://github.com/devagrawal09/jev-review/blob/main/README.md

## Links

- Repository: https://github.com/devagrawal09/jev-review
- Catalog entry: https://github.com/devagrawal09/jev-review
- Fetched: 2026-12-10

[Back to the showcase](README.md)
