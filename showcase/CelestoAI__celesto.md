# CelestoAI/celesto

celesto · Verification & guardrails · 2,280 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> A Celesto PR-review example prepares sandbox checks and compares a general model with Jev on candidate findings.

From the catalog entry in `data/entries.json`.

## Use case

A developer gives an AI agent its own sandboxed computer to run code and checks. A PR-review example compares a general model with Jev on candidate findings.

Source: https://github.com/CelestoAI/celesto/blob/main/README.md

## Screenshots

![CelestoAI/celesto homepage](media/CelestoAI__celesto.png)

Source: https://celesto.ai/docs?utm_source=github

## Quickstart

From the README section "1. Install Celesto":

```bash
curl -fsSL https://celesto.ai/install.sh | bash
pip install celesto
celesto setup
celesto doctor
```

Source: https://github.com/CelestoAI/celesto/blob/main/README.md

## For coding agents

Runs the test suite inside a Celesto computer and returns JSON.

```bash
celesto computer exec agent-job --json -- python -m pytest
```

Source: https://github.com/CelestoAI/celesto/blob/main/README.md

## Links

- Repository: https://github.com/CelestoAI/celesto
- Catalog entry: https://github.com/CelestoAI/celesto
- Homepage: https://celesto.ai/docs?utm_source=github
- Fetched: 2026-12-10

[Back to the showcase](README.md)
