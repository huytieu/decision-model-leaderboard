# da-vinci-noob/pi-jev-model-router

pi-jev-model-router · CLI & pipelines · 16 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Route pi prompts to task-appropriate model tiers with TypeSafe Jev typed judgments.

From the catalog entry in `data/entries.json`.

## Use case

A developer using the pi coding agent routes each prompt to a model tier chosen from Jev answers. Jev rates task kind, complexity, capability and deep-reasoning need, then a budget policy can downgrade the tier.

Decision shape: choice, score, yes/no.

Source: https://github.com/da-vinci-noob/pi-jev-model-router/blob/main/README.md

## Screenshots

![Routing decision shown in the transcript](https://raw.githubusercontent.com/da-vinci-noob/pi-jev-model-router/main/assets/decision-entry.png)

Source: https://github.com/da-vinci-noob/pi-jev-model-router/blob/main/README.md

## Quickstart

From the README section "1. Install pi":

```bash
npm install -g --ignore-scripts @earendil-works/pi-coding-agent
pi install npm:pi-jev-model-router
pi install git:github.com/da-vinci-noob/pi-jev-model-router@v0.8.0
pi install /absolute/path/to/pi-jev-model-router
pi -e npm:pi-jev-model-router
pi list                       # show installed packages
pi update --extensions        # update packages
pi remove npm:pi-jev-model-router
```

Source: https://github.com/da-vinci-noob/pi-jev-model-router/blob/main/README.md

## For coding agents

Installs the pi-jev-model-router extension so prompts are routed by Jev.

```bash
pi install npm:pi-jev-model-router
```

Source: https://github.com/da-vinci-noob/pi-jev-model-router/blob/main/README.md

## Links

- Repository: https://github.com/da-vinci-noob/pi-jev-model-router
- Catalog entry: https://github.com/da-vinci-noob/pi-jev-model-router
- Fetched: 2026-12-10

[Back to the showcase](README.md)
