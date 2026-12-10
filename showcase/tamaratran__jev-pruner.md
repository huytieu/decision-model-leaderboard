# tamaratran/jev-pruner

jev-pruner · Agent decisions · 171 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Claude Code plugin that trims long Bash output with Jev before the model ever sees it, keeping terminal noise out of the window.

From the catalog entry in `data/entries.json`.

## Use case

A Claude Code user runs Bash commands with long output. Jev trims noisy stdout before the model sees it, and output of 10,000 estimated tokens or fewer passes untouched.

Source: https://github.com/tamaratran/jev-pruner/blob/main/README.md

## Screenshots

![tamaratran/jev-pruner GitHub card](https://opengraph.githubassets.com/1/tamaratran/jev-pruner)

Source: https://github.com/tamaratran/jev-pruner

## Quickstart

From the README section "1. Install Codex and sign in":

```sh
npm install -g @openai/codex@0.152.1
codex --version
codex login
codex login status
```

Source: https://github.com/tamaratran/jev-pruner/blob/main/README.md

## For coding agents

Adds the plugin marketplace from the cloned repository and installs the jev-pruner plugin in Codex.

```sh
codex plugin marketplace add "$PWD"
codex plugin add jev-pruner@jev-pruner-codex
```

Source: https://github.com/tamaratran/jev-pruner/blob/main/README.md

## Links

- Repository: https://github.com/tamaratran/jev-pruner
- Catalog entry: https://github.com/tamaratran/jev-pruner
- Fetched: 2026-12-10

[Back to the showcase](README.md)
