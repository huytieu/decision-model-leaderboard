# awlevin/typesafe-computer-use

typesafe-computer-use · Browser & OS action · 1,327 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Drives a Mac from a plain-English goal at about a fiftieth of a cent per step: OCR the screen, Jev classifies the next action, a writing model only for free text.

From the catalog entry in `data/entries.json`.

## Use case

A Mac user types a goal like going to a site and reaching a checkout page. Jev classifies each next action from the OCR of the screen, with a writing model used only for free text.

Decision shape: choice.

Source: https://github.com/awlevin/typesafe-computer-use/blob/main/README.md

## Screenshots

![awlevin/typesafe-computer-use GitHub card](https://opengraph.githubassets.com/1/awlevin/typesafe-computer-use)

Source: https://github.com/awlevin/typesafe-computer-use

## Quickstart

From the README section "Install":

```
git clone https://github.com/awlevin/typesafe-computer-use
cd typesafe-computer-use
uv sync
cp .env.example .env     # fill in the keys
```

Source: https://github.com/awlevin/typesafe-computer-use/blob/main/README.md

## For coding agents

Runs a goal as a dry run, then drives the machine with the --act flag.

```text
uv run clicker "open the Playground"                 # dry run: one step, prints what it would do
uv run clicker "open the Playground" --act           # drives the machine, up to 100 steps
```

Source: https://github.com/awlevin/typesafe-computer-use/blob/main/README.md

## Links

- Repository: https://github.com/awlevin/typesafe-computer-use
- Catalog entry: https://github.com/awlevin/typesafe-computer-use
- Fetched: 2026-12-10

[Back to the showcase](README.md)
