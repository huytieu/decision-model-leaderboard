# Mapika/decider

decider · Open decision models · 1,045 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Reproduces the System One shape with a Qwen3.5-2B fine-tune that emits typed decisions with calibrated probabilities in one pass.

From the catalog entry in `data/entries.json`.

## Use case

A support workflow asks Decider which team (billing, technical or sales) should handle a card charged twice. It returns the choice, a confidence and probabilities.

Decision shape: choice, score, yes/no.

Source: https://github.com/Mapika/decider/blob/main/README.md

## Screenshots

![decider playing Tetris, Breakout, Pong, Snake and Connect Four; each tile shows the three most probable options and the decision time](https://raw.githubusercontent.com/Mapika/decider/main/media/showcase.gif)

![decider-4b v2.1 against v3 on the same requests: sarcasm, stance, smart-home rules, out-of-scope intent, trial eligibility, a ledger, a chart image](https://raw.githubusercontent.com/Mapika/decider/main/media/v1.10_whats_new.gif)

![decider-31b v2 on images we drew: a web agent clicking through a shop, a live dashboard, a shelf camera, receipts, forms, a process chart](https://raw.githubusercontent.com/Mapika/decider/main/media/v1.10_images.gif)

Source: https://github.com/Mapika/decider/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
pip install decider-ai                                     # or: git clone https://github.com/Mapika/decider && pip install -e ".[serve]"
```

Source: https://github.com/Mapika/decider/blob/main/README.md

## For coding agents

Loads the 2B model and runs one typed decision in Python.

```python
from decider.infer import Decider
d = Decider("Mapika/decider-2b")        # downloads the weights on first use; CUDA, else MPS, else CPU
d.decide("My card was charged twice.", [{"question": "Which team?", "options": ["billing", "technical", "sales"]}])
```

Source: https://github.com/Mapika/decider/blob/main/README.md

## Links

- Repository: https://github.com/Mapika/decider
- Catalog entry: https://github.com/Mapika/decider
- Fetched: 2026-12-10

[Back to the showcase](README.md)
