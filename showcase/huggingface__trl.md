# huggingface/trl

TRL · Scoring & ranking · 19,947 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Library for training transformers with RL, including reward model training.

From the catalog entry in `data/entries.json`.

## Use case

A researcher post-trains a model on a preference dataset such as ultrafeedback_binarized. The library includes reward model training.

Source: https://github.com/huggingface/trl/blob/main/README.md

## Screenshots

![huggingface/trl homepage](media/huggingface__trl.png)

Source: http://hf.co/docs/trl

## For coding agents

Trains a reward model with RewardTrainer on a preference dataset.

```python
from trl import RewardTrainer
from datasets import load_dataset

dataset = load_dataset("trl-lib/ultrafeedback_binarized", split="train")

trainer = RewardTrainer(
    model="Qwen/Qwen2.5-0.5B-Instruct",
    train_dataset=dataset,
)
```

Source: https://github.com/huggingface/trl/blob/main/README.md

## Links

- Repository: https://github.com/huggingface/trl
- Catalog entry: https://github.com/huggingface/trl
- Homepage: http://hf.co/docs/trl
- Fetched: 2026-12-10

[Back to the showcase](README.md)
