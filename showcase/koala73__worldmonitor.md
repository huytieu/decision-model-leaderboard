# koala73/worldmonitor

WorldMonitor · Classification & routing · 91,929 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Real-time global intelligence dashboard using TypeSafe Jev questions to score news headline severity into 5 threat levels and categorize events across 14 conflict, cyber, and infrastructure domains.

From the catalog entry in `data/entries.json`.

## Use case

An analyst watches a real-time global dashboard. TypeSafe Jev questions score news headline severity into 5 threat levels and categorize events across 14 domains.

Decision shape: score, choice.

Source: https://github.com/koala73/worldmonitor/blob/main/README.md

## Screenshots

![World Monitor Dashboard](https://raw.githubusercontent.com/koala73/worldmonitor/main/docs/images/worldmonitor-7-mar-2026.jpg)

![World Monitor terminal dashboard](https://raw.githubusercontent.com/koala73/worldmonitor/main/docs/images/tui/overview.webp)

Source: https://github.com/koala73/worldmonitor/blob/main/README.md

## Quickstart

From the README section "Quick Start":

```bash
curl -fsSL https://www.worldmonitor.app/install.sh | bash
git clone https://github.com/koala73/worldmonitor.git
cd worldmonitor
npm install
npm run dev
npm run dev:tech       # tech.worldmonitor.app
npm run dev:finance    # finance.worldmonitor.app
npm run dev:commodity  # commodity.worldmonitor.app
npm run dev:happy      # happy.worldmonitor.app
npm run dev:energy     # energy.worldmonitor.app
```

Source: https://github.com/koala73/worldmonitor/blob/main/README.md

## For coding agents

Lists the MCP tools and shows how to query risk from the worldmonitor CLI.

```sh
  npx worldmonitor tools          # run ad-hoc — list every MCP tool (no key needed)
  npm install -g worldmonitor     # or install the `worldmonitor` (alias `wm`) command
  brew install worldmonitor       # or install it with Homebrew
  worldmonitor risk IR --api-key wm_xxx
  
```

Source: https://github.com/koala73/worldmonitor/blob/main/README.md

## Links

- Repository: https://github.com/koala73/worldmonitor
- Catalog entry: https://github.com/koala73/worldmonitor
- Homepage: https://www.worldmonitor.app
- Fetched: 2026-12-10

[Back to the showcase](README.md)
