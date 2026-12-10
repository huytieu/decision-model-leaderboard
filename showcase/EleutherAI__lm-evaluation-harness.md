# EleutherAI/lm-evaluation-harness

lm-evaluation-harness · Evaluation & benchmarks · 14,636 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Few-shot evaluation framework for language models.

From the catalog entry in `data/entries.json`.

## Use case

A researcher runs a model on benchmark tasks such as hellaswag from the command line. Backends include hf, vllm and API models.

Source: https://github.com/EleutherAI/lm-evaluation-harness/blob/main/README.md

## Screenshots

![EleutherAI/lm-evaluation-harness homepage](media/EleutherAI__lm-evaluation-harness.png)

Source: https://www.eleuther.ai

## Quickstart

From the README section "Install":

```bash
git clone --depth 1 https://github.com/EleutherAI/lm-evaluation-harness
cd lm-evaluation-harness
pip install -e .
```

Source: https://github.com/EleutherAI/lm-evaluation-harness/blob/main/README.md

## For coding agents

Runs the hellaswag task on a Hugging Face model.

```bash
lm_eval --model hf \
    --model_args pretrained=EleutherAI/gpt-j-6B \
    --tasks hellaswag \
    --device cuda:0 \
    --batch_size 8
```

Source: https://github.com/EleutherAI/lm-evaluation-harness/blob/main/README.md

## Links

- Repository: https://github.com/EleutherAI/lm-evaluation-harness
- Catalog entry: https://github.com/EleutherAI/lm-evaluation-harness
- Homepage: https://www.eleuther.ai
- Fetched: 2026-12-10

[Back to the showcase](README.md)
