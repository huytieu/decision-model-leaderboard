# notque/vexjoy-agent

vexjoy-agent · Verification & guardrails · 453 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> An optional Jev routing path that matches VexJoy requests to specialist Agents, skills and workflows.

From the catalog entry in `data/entries.json`.

## Use case

A developer describes an outcome in plain English to a coding CLI. An optional Jev routing path matches the request to specialist agents, skills, and workflows.

Source: https://github.com/notque/vexjoy-agent/blob/main/README.md

## Screenshots

![notque/vexjoy-agent homepage](media/notque__vexjoy-agent.png)

Source: https://vexjoy.com

## Quickstart

From the README section "Quick Start":

```bash
git clone https://github.com/notque/vexjoy-agent.git ~/vexjoy-agent
cd ~/vexjoy-agent
./install.sh
claude plugin marketplace add ./plugins/jev-auto-compact
claude plugin install jev-auto-compact@jev-auto-compact -y
claude --system-prompt "."
```

Source: https://github.com/notque/vexjoy-agent/blob/main/README.md

## For coding agents

Sets the environment so Jev runs through Vercel AI Gateway.

```bash
# Preferred: Jev through Vercel AI Gateway
export JEV_TRANSPORT=vercel
export AI_GATEWAY_API_KEY=...
```

Source: https://github.com/notque/vexjoy-agent/blob/main/README.md

## Links

- Repository: https://github.com/notque/vexjoy-agent
- Catalog entry: https://github.com/notque/vexjoy-agent
- Homepage: https://vexjoy.com
- Fetched: 2026-12-10

[Back to the showcase](README.md)
