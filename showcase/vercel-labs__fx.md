# vercel-labs/fx

fx · Verification & guardrails · 4,277 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Ships a `typesafe_permission_reviewer` builtin so the agent's permission decisions run through Jev rather than an LLM call.

From the catalog entry in `data/entries.json`.

## Use case

A developer runs a native coding agent in a terminal, CI, or sandbox. The typesafe_permission_reviewer builtin sends each permission decision of the agent to Jev.

Source: https://github.com/vercel-labs/fx/blob/main/README.md

## Screenshots

![vercel-labs/fx homepage](media/vercel-labs__fx.png)

Source: https://fx.sh

## Quickstart

From the README section "Install":

```bash
curl -fsSL https://fx.sh/setup.sh | bash
fx login                    # choose a provider
fx login vercel             # Vercel AI Gateway
fx login vercel --api-key   # AI Gateway API key
fx login google             # Google AI Ultra plan
fx login google --api-key   # Gemini API key
fx login codex              # ChatGPT subscription
fx login grok               # Grok subscription
cd your-project
fx
fx ask "explain the changes in this repository"
fx ask --json "summarize the failing tests" | jq -r .final_output
```

Source: https://github.com/vercel-labs/fx/blob/main/README.md

## For coding agents

Runs a one-off agent question from a script and extracts the final output with jq.

```bash
fx ask "explain the changes in this repository"
fx ask --json "summarize the failing tests" | jq -r .final_output
```

Source: https://github.com/vercel-labs/fx/blob/main/README.md

## Links

- Repository: https://github.com/vercel-labs/fx
- Catalog entry: https://github.com/vercel-labs/fx
- Homepage: https://fx.sh
- Fetched: 2026-12-10

[Back to the showcase](README.md)
