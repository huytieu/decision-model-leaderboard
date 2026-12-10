# NiazMorshed2007/jev-review

Jev Review MCP · Agent decisions · 260 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Claude Code, Codex, Cursor, and OpenCode get structured quality review from Jev while they write.

From the catalog entry in `data/entries.json`.

## Use case

A coding agent wants quality feedback while it writes code. Jev Review is a local MCP server that returns scores across correctness, complexity, changeability, modularity, tests and security.

Decision shape: score.

Source: https://github.com/NiazMorshed2007/jev-review/blob/main/README.md

## Screenshots

![NiazMorshed2007/jev-review GitHub card](https://opengraph.githubassets.com/1/NiazMorshed2007/jev-review)

Source: https://github.com/NiazMorshed2007/jev-review

## Quickstart

From the README section "Quick start":

```bash
export JEV_API_KEY="your-key"
npx plugins add NiazMorshed2007/jev-review
```

Source: https://github.com/NiazMorshed2007/jev-review/blob/main/README.md

## For coding agents

Registers the Jev Review MCP server in Claude Code.

```bash
claude mcp add --scope user jev-review -- node /absolute/path/to/jev-review/dist/server.js
```

Source: https://github.com/NiazMorshed2007/jev-review/blob/main/README.md

## Links

- Repository: https://github.com/NiazMorshed2007/jev-review
- Catalog entry: https://github.com/NiazMorshed2007/jev-review
- Fetched: 2026-12-10

[Back to the showcase](README.md)
