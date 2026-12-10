# vercel-labs/ai-cli

ai-cli · Verification & guardrails · 960 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Vercel Labs terminal client whose `decide` command sends a state and typed questions to `typesafe-ai/jev` on AI Gateway.

From the catalog entry in `data/entries.json`.

## Use case

A developer makes typed decisions from the terminal by piping in a ticket. The decide command sends the state and typed questions to typesafe-ai/jev on AI Gateway.

Decision shape: yes/no, choice, score.

Source: https://github.com/vercel-labs/ai-cli/blob/main/README.md

## Screenshots

![vercel-labs/ai-cli homepage](media/vercel-labs__ai-cli.png)

Source: https://ai-cli.dev

## Quickstart

From the README section "Install":

```bash
npm install -g ai-cli
ai login
```

Source: https://github.com/vercel-labs/ai-cli/blob/main/README.md

## For coding agents

Pipes a ticket into ai decide with boolean, choice, and score questions.

```bash
cat ticket.txt |
  ai decide \
    --boolean "refund=Refund requested?" \
    --choice "team=Which team?" \
    --choices "team=billing,support" \
    --score "tone=How positive?" \
```

Source: https://github.com/vercel-labs/ai-cli/blob/main/README.md

## Links

- Repository: https://github.com/vercel-labs/ai-cli
- Catalog entry: https://github.com/vercel-labs/ai-cli
- Homepage: https://ai-cli.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
