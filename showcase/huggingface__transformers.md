# huggingface/transformers

Transformers · SDKs & integrations · 169,751 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Version 5.23.0 adds `AutoModelForDecision` and a `decision` pipeline that load the decision heads shipped with open models.

From the catalog entry in `data/entries.json`.

## Use case

A developer loads decision heads shipped with open models through AutoModelForDecision or the decision pipeline added in version 5.23.0. Transformers uses one model definition for inference and training.

Source: https://github.com/huggingface/transformers/blob/main/README.md

## Screenshots

![screenshot](https://huggingface.co/datasets/huggingface/documentation-images/resolve/main/transformers/transformers_as_a_model_definition.png)

Source: https://github.com/huggingface/transformers/blob/main/README.md

## For coding agents

Runs a text-generation pipeline in Transformers.

```py
from transformers import pipeline

pipe = pipeline(task="text-generation", model="Qwen/Qwen3-0.6B")
messages = [
    {"role": "user", "content": "What's the secret to baking a really good cake? Answer in one sentence."},
]
output = pipe(messages, tokenizer_encode_kwargs={"enable_thinking": False})
```

Source: https://github.com/huggingface/transformers/blob/main/README.md

## Links

- Repository: https://github.com/huggingface/transformers
- Catalog entry: https://github.com/huggingface/transformers/releases/tag/v5.23.0
- Homepage: https://huggingface.co/transformers
- Fetched: 2026-12-10

[Back to the showcase](README.md)
