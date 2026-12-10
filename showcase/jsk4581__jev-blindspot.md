# jsk4581/jev-blindspot

jev-blindspot · CLI & pipelines · 15 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> A side panel for Claude Code and Codex CLI that shows the blind spots of each prompt you submit: what the request would have needed to consider and shows no sign.

From the catalog entry in `data/entries.json`.

## Use case

A Claude Code or Codex CLI user gets a side-panel review of each submitted prompt. Jev decides whether a review is needed, and the user decides what to clarify.

Source: https://github.com/jsk4581/jev-blindspot/blob/main/README.md

## Screenshots

![The jev-blindspot web UI in a browser tab](https://raw.githubusercontent.com/jsk4581/jev-blindspot/main/docs/panel.png)

![The jev-blindspot band above the Claude Code prompt, listing three blind spots](https://raw.githubusercontent.com/jsk4581/jev-blindspot/main/docs/band.png)

Source: https://github.com/jsk4581/jev-blindspot/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
npm install -g jev-blindspot
mkdir -p ~/.config/jev-blindspot
echo 'TYPESAFE_API_KEY=your-key' > ~/.config/jev-blindspot/env && chmod 600 ~/.config/jev-blindspot/env
jev-blindspot install-hook      # hooks into every agent it finds
```

Source: https://github.com/jsk4581/jev-blindspot/blob/main/README.md

## For coding agents

Installs the hook that reviews each prompt in Claude Code or Codex CLI.

```bash
npm install -g jev-blindspot
mkdir -p ~/.config/jev-blindspot
echo 'TYPESAFE_API_KEY=your-key' > ~/.config/jev-blindspot/env && chmod 600 ~/.config/jev-blindspot/env
jev-blindspot install-hook      # hooks into every agent it finds
```

Source: https://github.com/jsk4581/jev-blindspot/blob/main/README.md

## Links

- Repository: https://github.com/jsk4581/jev-blindspot
- Catalog entry: https://github.com/jsk4581/jev-blindspot
- Fetched: 2026-12-10

[Back to the showcase](README.md)
