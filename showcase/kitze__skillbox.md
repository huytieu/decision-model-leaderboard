# kitze/skillbox

skillbox · Verification & guardrails · 286 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Self-hosted versioned skills library that adds optional Jev recommendations using your own TypeSafe or Gateway key.

From the catalog entry in `data/entries.json`.

## Use case

A team hosts a versioned skills library for its AI agents and reaches it over MCP. Jev recommendations are optional and use the team's own OpenRouter, TypeSafe or Vercel AI Gateway key.

Source: https://github.com/kitze/skillbox/blob/main/README.md

## Screenshots

![kitze/skillbox GitHub card](https://opengraph.githubassets.com/1/kitze/skillbox)

Source: https://github.com/kitze/skillbox

## Quickstart

From the README section "Quick start":

```sh
git clone https://github.com/kitze/skillbox.git
cd skillbox
bash scripts/skillbox.sh setup
# Creates .env with unique random credentials, mode 0600; refuses to overwrite.
bash scripts/skillbox.sh start
bun install --frozen-lockfile
# Set DATABASE_URL, SKILLBOX_ADMIN_TOKEN (at least 32 random characters),
# and SKILLBOX_ORIGIN=http://127.0.0.1:4791 in your protected environment.
bun run build
bun run start
```

Source: https://github.com/kitze/skillbox/blob/main/README.md

## Links

- Repository: https://github.com/kitze/skillbox
- Catalog entry: https://github.com/kitze/skillbox
- Fetched: 2026-12-10

[Back to the showcase](README.md)
