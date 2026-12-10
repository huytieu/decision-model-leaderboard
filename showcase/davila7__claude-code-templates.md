# davila7/claude-code-templates

claude-code-templates · Verification & guardrails · 34,938 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> CLI configuration suite for Claude Code featuring a `jev-guardrails` mod that screens prompts and turns against jailbreaks, harm, and policy breaches via TypeSafe System One.

From the catalog entry in `data/entries.json`.

## Use case

A developer installs Claude Code components from one catalog. The suite includes a jev-guardrails mod that screens prompts and turns against jailbreaks, harm, and policy breaches.

Source: https://github.com/davila7/claude-code-templates/blob/main/README.md

## Screenshots

![The aitmpl.com component catalog](https://raw.githubusercontent.com/davila7/claude-code-templates/main/docs/images/readme/aitmpl-catalog-dark.png)

Source: https://github.com/davila7/claude-code-templates/blob/main/README.md

## Quickstart

From the README section "Quickstart":

```bash
# Browse the catalog and install interactively
npx claude-code-templates@latest

# Install one component
npx claude-code-templates@latest --skill creative-design/frontend-design

# Install a stack in one command
npx claude-code-templates@latest \
  --agent development-team/frontend-developer \
  --command testing/generate-tests \
  --mcp integration/github-integration
```

Source: https://github.com/davila7/claude-code-templates/blob/main/README.md

## For coding agents

Installs a single skill component with the CLI.

```bash
# Install one component
npx claude-code-templates@latest --skill creative-design/frontend-design
```

Source: https://github.com/davila7/claude-code-templates/blob/main/README.md

## Links

- Repository: https://github.com/davila7/claude-code-templates
- Catalog entry: https://github.com/davila7/claude-code-templates
- Homepage: https://www.aitmpl.com
- Fetched: 2026-12-10

[Back to the showcase](README.md)
