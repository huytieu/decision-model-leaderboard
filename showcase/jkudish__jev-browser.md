# jkudish/jev-browser

jev-browser · Browser & OS action · 380 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Headless browser agent where Jev picks click, type, select or done and code owns budgets and stop gates.

From the catalog entry in `data/entries.json`.

## Use case

A coding agent needs to browse a real site, such as filling a contact form and stopping before submitting. Jev picks click, type, select or done at each step, while code owns budgets and stop gates.

Decision shape: choice.

Source: https://github.com/jkudish/jev-browser/blob/main/README.md

## Screenshots

![jev-browser searching GitHub and opening its own Releases page, judgment trace on the right](https://raw.githubusercontent.com/jkudish/jev-browser/main/assets/github-demo.gif)

Source: https://github.com/jkudish/jev-browser/blob/main/README.md

## Quickstart

From the README section "Let an agent install it for you":

```
npx -y @jkudish/jev-browser --help
amp mcp add jev-browser -- npx -y @jkudish/jev-browser
claude mcp add jev-browser -- npx -y @jkudish/jev-browser
[mcp_servers.jev-browser]
command = "npx"
args = ["-y", "@jkudish/jev-browser"]
```

Source: https://github.com/jkudish/jev-browser/blob/main/README.md

## For coding agents

Registers the Jev Browser MCP server in Claude Code.

```bash
claude mcp add jev-browser -- npx -y @jkudish/jev-browser
```

Source: https://github.com/jkudish/jev-browser/blob/main/README.md

## Links

- Repository: https://github.com/jkudish/jev-browser
- Catalog entry: https://github.com/jkudish/jev-browser
- Fetched: 2026-12-10

[Back to the showcase](README.md)
