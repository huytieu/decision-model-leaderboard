# bespokelabsai/nimble

Bespoke Nimble · Open decision models · 2,347 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> A LoRA on Qwen3.5-9B that scores one allowed answer token per `Choice`, boolean or rubric-score question, released with its data pipeline, training config and eval harness under Apache-2.0.

From the catalog entry in `data/entries.json`.

## Use case

A developer gives Nimble some text and a schema of questions. It picks an answer for each choice, true or false, or rubric-score question and returns probabilities.

Decision shape: choice, yes/no, score.

Source: https://github.com/bespokelabsai/nimble/blob/main/README.md

## Screenshots

![Introducing Bespoke Nimble. Serving reads the prompt once and then scores one answer token per question. Data curation changes one fact so that the correct answer flips. Training fine-tunes Qwen3.5-9B with LoRA on the answer tokens only. On 324 held-out examples, Bespoke-Nimble-9B matches 90.1% of the reference labels, compared with 66.4% for its base model and 93.2% for Jev 1.13.0.](https://raw.githubusercontent.com/bespokelabsai/nimble/main/assets/diagrams/nimble-infographic.svg)

![Reference-label agreement on the same 324 examples: Jev 93.21%, Bespoke-Nimble-9B 90.12%, Qwen3.8-27B 84.88%, Qwen3.5-9B 66.36%, Qwen3.5-4B 61.42%, Qwen3.5-0.8B 45.37%, and Gemma 3 270M IT 28.70%.](https://raw.githubusercontent.com/bespokelabsai/nimble/main/assets/evidence-324-comparison.svg)

![The Decision Index chart with the size filter set to models up to 24.4B. Jev, the reference model, scores 60.1. Bespoke Nimble 9B v3 scores 54.7, the highest score of the open models. The next model, Nace.AI Drex v1.5, scores 50.8.](https://raw.githubusercontent.com/bespokelabsai/nimble/main/assets/timeline/nimble-v3-decision-index-under-25b.png)

Source: https://github.com/bespokelabsai/nimble/blob/main/README.md

## Quickstart

From the README section "Quickstart":

```sh
git clone https://github.com/bespokelabsai/nimble.git nimble
cd nimble
```

Source: https://github.com/bespokelabsai/nimble/blob/main/README.md

## For coding agents

Builds a ParallelScorer from the saved model config to score typed questions locally.

```python
from nimble.scoring.parallel_scorer import ParallelScorer

config = json.loads(Path(".cache/nimble-model.json").read_text())
scorer = ParallelScorer(**config)
```

Source: https://github.com/bespokelabsai/nimble/blob/main/README.md

## Links

- Repository: https://github.com/bespokelabsai/nimble
- Catalog entry: https://github.com/bespokelabsai/nimble
- Fetched: 2026-12-10

[Back to the showcase](README.md)
