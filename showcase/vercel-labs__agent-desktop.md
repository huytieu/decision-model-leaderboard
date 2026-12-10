# vercel-labs/agent-desktop

jev-desktop (lahfir) · Browser & OS action · 28,704 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> An optional Jev skill for agent-desktop that chooses controls and actions from native accessibility data.

From the catalog entry in `data/entries.json`.

## Use case

An agent drives desktop apps such as Finder through the OS accessibility tree. An optional Jev skill chooses which control and action to use from that native accessibility data.

Source: https://github.com/vercel-labs/agent-desktop/blob/main/README.md

## Screenshots

![The calling agent runs the agent-desktop CLI or the C library. Both go through agent-desktop-core and the PlatformAdapter trait to one platform crate, chosen at compile time, which reads the target app through the AX API on macOS, UI Automation on Windows, or AT-SPI on Linux.](https://raw.githubusercontent.com/vercel-labs/agent-desktop/main/assets/architecture-light.png)

Source: https://github.com/vercel-labs/agent-desktop/blob/main/README.md

## Quickstart

From the README section "Install":

```bash
npm install -g agent-desktop
agent-desktop status                # platform, permissions, supported surfaces
agent-desktop permissions --guide   # macOS: walks you through the Accessibility grant
```

Source: https://github.com/vercel-labs/agent-desktop/blob/main/README.md

## For coding agents

Registers agent-desktop as an MCP server so an agent can see and operate desktop apps.

```json
{ "mcpServers": { "agent-desktop": { "command": "agent-desktop", "args": ["mcp"] } } }
```

Source: https://github.com/vercel-labs/agent-desktop/blob/main/README.md

## Links

- Repository: https://github.com/vercel-labs/agent-desktop
- Catalog entry: https://github.com/lahfir/agent-desktop
- Homepage: https://agent-browser.dev/desktop
- Fetched: 2026-12-10

[Back to the showcase](README.md)
