# cisco-ai-defense/skill-scanner

Skill Scanner · Verification & guardrails · 2,820 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Cisco's scanner hunts prompt injection and exfiltration in agent skills, and ships a System One analyzer as a deliberately advisory tier that cannot emit a finding or change a severity.

From the catalog entry in `data/entries.json`.

## Use case

A security engineer scans agent skills for prompt injection, data exfiltration, and malicious code patterns. A System One analyzer adds an advisory tier that cannot emit a finding or change a severity.

Source: https://github.com/cisco-ai-defense/skill-scanner/blob/main/README.md

## Screenshots

![cisco-ai-defense/skill-scanner homepage](media/cisco-ai-defense__skill-scanner.png)

Source: https://cisco-ai-defense.github.io/docs/skill-scanner

## Quickstart

From the README section "Installation":

```bash
# Using uv (recommended)
uv pip install cisco-ai-skill-scanner

# As a standalone tool
uv tool install cisco-ai-skill-scanner   # or: pipx install cisco-ai-skill-scanner

# Using pip
pip install cisco-ai-skill-scanner

# Using Homebrew (macOS 14+)
brew tap cisco-ai-defense/skill-scanner https://github.com/cisco-ai-defense/skill-scanner
brew install cisco-ai-defense/skill-scanner/skill-scanner
```

Source: https://github.com/cisco-ai-defense/skill-scanner/blob/main/README.md

## For coding agents

Starts the skill-scanner command line tool.

```bash
skill-scanner
```

Source: https://github.com/cisco-ai-defense/skill-scanner/blob/main/README.md

## Links

- Repository: https://github.com/cisco-ai-defense/skill-scanner
- Catalog entry: https://github.com/cisco-ai-defense/skill-scanner
- Homepage: https://cisco-ai-defense.github.io/docs/skill-scanner
- Fetched: 2026-12-10

[Back to the showcase](README.md)
