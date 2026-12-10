# fastino-ai/GLiNER2

GLiNER2 · Evaluation & benchmarks · 2,524 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> One schema-conditioned encoder for classification, extraction and relations in one pass.

From the catalog entry in `data/entries.json`.

## Use case

A developer extracts entities, classifies text and pulls relations from one schema in a single pass. It runs locally, for example to find company, person, product and location in a sentence.

Source: https://github.com/fastino-ai/GLiNER2/blob/main/README.md

## Screenshots

![fastino-ai/GLiNER2 GitHub card](https://opengraph.githubassets.com/1/fastino-ai/GLiNER2)

Source: https://github.com/fastino-ai/GLiNER2

## Quickstart

From the README section "🚀 Installation & Quick Start":

```bash
# Schema validation, API client, training-data utilities — no torch required
pip install gliner2

# Local model inference and LoRA support
pip install gliner2[local]

# Local inference with optimized DeBERTa-v2/v3 attention
pip install "gliner2[disentangled-flash]"

# Model training and recipe configuration (adds sentencepiece and protobuf,
# needed to build models from raw encoders such as microsoft/deberta-v3-base)
pip install gliner2[train]
```

Source: https://github.com/fastino-ai/GLiNER2/blob/main/README.md

## For coding agents

Loads a GLiNER2.5 checkpoint and extracts entities.

```python
from gliner2 import AutoExtractor  # requires gliner2[local]

# Default English GLiNER2.5 boundary checkpoint
model = AutoExtractor.from_pretrained("fastino/gliner2.5-base-v1")

text = "Apple CEO Tim Cook announced iPhone 15 in Cupertino yesterday."
result = model.extract_entities(text, ["company", "person", "product", "location"])

print(result)
```

Source: https://github.com/fastino-ai/GLiNER2/blob/main/README.md

## Links

- Repository: https://github.com/fastino-ai/GLiNER2
- Catalog entry: https://github.com/fastino-ai/GLiNER2
- Fetched: 2026-12-10

[Back to the showcase](README.md)
