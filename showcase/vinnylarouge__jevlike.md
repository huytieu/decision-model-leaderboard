# vinnylarouge/jevlike

jevlike · Open decision models · 1,375 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Train a small one-pass scorer that maps context + N text options to a probability per option.

From the catalog entry in `data/entries.json`.

## Use case

A developer trains a small model that scores a changing list of text options for a piece of text. It returns one probability for each option in one pass.

Decision shape: choice.

Source: https://github.com/vinnylarouge/jevlike/blob/main/README.md

## Screenshots

![Each option queries the context, receives an attended context vector, and becomes one probability.](https://raw.githubusercontent.com/vinnylarouge/jevlike/main/docs/architecture.svg)

Source: https://github.com/vinnylarouge/jevlike/blob/main/README.md

## Quickstart

From the README section "Quickstart":

```sh
uv venv
source .venv/bin/activate
uv pip install -e '.[dev]'

jevlike-data synthetic --output data/synthetic
jevlike-train data/synthetic/train.jsonl \
  --validation data/synthetic/validation.jsonl \
  --output runs/synthetic.pt
jevlike-eval runs/synthetic.pt data/synthetic/test.jsonl
jevlike-predict runs/synthetic.pt \
  --context "Choose the exact badge amber badger. Badge: amber badger." \
  --option "azure crane" \
```

Source: https://github.com/vinnylarouge/jevlike/blob/main/README.md

## For coding agents

Predicts the probability of each option for a context with the jevlike-predict command.

```sh
jevlike-predict runs/synthetic.pt \
  --context "Choose the exact badge amber badger. Badge: amber badger." \
  --option "azure crane" \
  --option "amber badger" \
  --option "gold heron"
```

Source: https://github.com/vinnylarouge/jevlike/blob/main/README.md

## Links

- Repository: https://github.com/vinnylarouge/jevlike
- Catalog entry: https://github.com/vinnylarouge/jevlike
- Fetched: 2026-12-10

[Back to the showcase](README.md)
