# Paca-AI/paca

Paca · Classification & routing · 2,175 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Self-hosted open-source Jira alternative that auto-assigns tasks with a Jev `Choice` over member descriptions, fills blank task fields with `Choice` and `Score` questions.

From the catalog entry in `data/entries.json`.

## Use case

A team runs a self-hosted project board where AI agents and humans work in one Scrum team. Jev Choice picks the assignee, and Choice and Score fill blank task fields.

Decision shape: choice, score.

Source: https://github.com/Paca-AI/paca/blob/master/README.md

## Screenshots

![Paca Demo: AI Agents as Real Scrum Teammates on the Scrumban Board](https://raw.githubusercontent.com/Paca-AI/paca/master/docs/assets/demo-assign-task.gif)

![Paca Plugin Marketplace: Install Community Plugins in One Click](https://raw.githubusercontent.com/Paca-AI/paca/master/docs/assets/demo-plugin-marketplace.gif)

![Paca v0.17.0: Jev AI: Agent Auto-routing, Task Auto-fill, Auto-assign, and Jev Conditions](https://raw.githubusercontent.com/Paca-AI/paca/master/docs/assets/demo-jev.gif)

Source: https://github.com/Paca-AI/paca/blob/master/README.md

## Quickstart

From the README section "Option 1 — Interactive install script":

```bash
curl -fsSL https://github.com/Paca-AI/paca/releases/latest/download/install.sh | bash
PACA_YES=1 bash <(curl -fsSL https://github.com/Paca-AI/paca/releases/latest/download/install.sh)
```

Source: https://github.com/Paca-AI/paca/blob/master/README.md

## For coding agents

Installs a local plugin into Paca using an API key.

```bash
./scripts/install-local-plugin.sh ./my-plugin --api-key <your-api-key>
```

Source: https://github.com/Paca-AI/paca/blob/master/README.md

## Links

- Repository: https://github.com/Paca-AI/paca
- Catalog entry: https://github.com/Paca-AI/paca
- Homepage: https://paca-ai.org
- Fetched: 2026-12-10

[Back to the showcase](README.md)
