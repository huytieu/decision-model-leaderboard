# jkudish/jev-mcp

jev-mcp (jkudish) · Inference engines & runtimes · 602 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> MCP server exposing eleven Jev judgment tools (verify, screen, noul, find, rerank, classify, decide, compare, extract, review, gate) behind fail-closed handling.

From the catalog entry in `data/entries.json`.

## Use case

A coding agent calls Jev MCP tools to verify claims against evidence or review a proposed diff before the task is called done. Each judgment comes back typed.

Decision shape: yes/no, choice, ranking.

Source: https://github.com/jkudish/jev-mcp/blob/main/README.md

## Screenshots

![jkudish/jev-mcp GitHub card](https://opengraph.githubassets.com/1/jkudish/jev-mcp)

Source: https://github.com/jkudish/jev-mcp

## Quickstart

From the README section "Let an agent install it for you":

```
npx -y @jkudish/jev-mcp
amp mcp add jev -- npx -y @jkudish/jev-mcp
claude mcp add jev -- npx -y @jkudish/jev-mcp
[mcp_servers.jev]
command = "npx"
args = ["-y", "@jkudish/jev-mcp"]
```

Source: https://github.com/jkudish/jev-mcp/blob/main/README.md

## For coding agents

Registers the Jev MCP server with Claude Code.

```bash
claude mcp add jev -- npx -y @jkudish/jev-mcp
```

Source: https://github.com/jkudish/jev-mcp/blob/main/README.md

## Links

- Repository: https://github.com/jkudish/jev-mcp
- Catalog entry: https://github.com/jkudish/jev-mcp
- Fetched: 2026-12-10

[Back to the showcase](README.md)
