# huggingface/setfit

SetFit · Evaluation & benchmarks · 2,879 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Prompt-free few-shot text classification on Sentence Transformers.

From the catalog entry in `data/entries.json`.

## Use case

A developer trains a text classifier from a few labeled examples, such as 8 per class on a sentiment dataset. It needs no prompts or verbalizers.

Source: https://github.com/huggingface/setfit/blob/main/README.md

## Screenshots

![screenshot](https://raw.githubusercontent.com/huggingface/setfit/main/assets/setfit.png)

Source: https://github.com/huggingface/setfit/blob/main/README.md

## Quickstart

From the README section "Installation":

```bash
pip install setfit
pip install git+https://github.com/huggingface/setfit.git
```

Source: https://github.com/huggingface/setfit/blob/main/README.md

## For coding agents

Few-shot trains a SetFit classifier.

```python
from datasets import load_dataset
from setfit import SetFitModel, Trainer, TrainingArguments, sample_dataset


# Load a dataset from the Hugging Face Hub
dataset = load_dataset("stanfordnlp/sst2")

# Simulate the few-shot regime by sampling 8 examples per class
train_dataset = sample_dataset(dataset["train"], label_column="label", num_samples=8)
```

Source: https://github.com/huggingface/setfit/blob/main/README.md

## Links

- Repository: https://github.com/huggingface/setfit
- Catalog entry: https://github.com/huggingface/setfit
- Homepage: https://hf.co/docs/setfit
- Fetched: 2026-12-10

[Back to the showcase](README.md)
