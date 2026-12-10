# Dicklesworthstone/skillranker

SkillRanker · Agent decisions · 149 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Standalone Rust CLI that uses Jev to rank candidate skills against live session context, advising the next step through a Claude Code UserPromptSubmit hook.

From the catalog entry in `data/entries.json`.

## Use case

A developer runs a Claude Code session with many skills installed. SkillRanker asks Jev which skills fit the next step and advises through a UserPromptSubmit hook.

Decision shape: choice, yes/no, ranking.

Source: https://github.com/Dicklesworthstone/skillranker/blob/main/README.md

## Screenshots

![Dicklesworthstone/skillranker GitHub card](https://opengraph.githubassets.com/1/Dicklesworthstone/skillranker)

Source: https://github.com/Dicklesworthstone/skillranker

## Quickstart

From the README section "Installer":

```bash
curl -fsSL "https://raw.githubusercontent.com/Dicklesworthstone/skillranker/main/install.sh?$(date +%s)" | bash -s -- --verify
# Install from a trusted local checkout.
bash install.sh --source . --verify

# Install an air-gapped archive with its adjacent .sha256 file.
bash install.sh --offline skillranker.tar.gz --verify
```

Source: https://github.com/Dicklesworthstone/skillranker/blob/main/README.md

## For coding agents

Ranks the available skills against the current session context.

```bash
sr capabilities --json   # Check implemented commands and integrations in your build
sr demo --case useful     # Inspect an offline fixture before connecting a session
sr rank --allow-network   # Rank skills for the selected session
```

Source: https://github.com/Dicklesworthstone/skillranker/blob/main/README.md

## Links

- Repository: https://github.com/Dicklesworthstone/skillranker
- Catalog entry: https://github.com/Dicklesworthstone/skillranker
- Fetched: 2026-12-10

[Back to the showcase](README.md)
