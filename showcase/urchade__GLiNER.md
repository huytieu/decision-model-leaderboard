# urchade/GLiNER

GLiNER · Evaluation & benchmarks · 4,354 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> You name the entity types at inference time.

From the catalog entry in `data/entries.json`.

## Use case

A developer extracts entity types of their own choosing, such as person, date and organization, from text without labeled data. The model runs on CPUs and consumer hardware.

Source: https://github.com/urchade/GLiNER/blob/main/README.md

## Screenshots

![urchade/GLiNER homepage](media/urchade__GLiNER.png)

Source: https://urchade.github.io/GLiNER

## Quickstart

From the README section "Installation":

```bash
pip install gliner
uv pip install gliner
uv pip install gliner[serve]  # or: pip install gliner ray[serve]
```

Source: https://github.com/urchade/GLiNER/blob/main/README.md

## For coding agents

Loads a GLiNER model and predicts entities for labels given at inference time.

```python
from gliner import GLiNER

model = GLiNER.from_pretrained("gliner-community/gliner_small-v2.5")

text = """
Cristiano Ronaldo dos Santos Aveiro (born 5 February 1985) is a Portuguese
professional footballer who plays as a forward for and captains both Saudi Pro
League club Al Nassr and the Portugal national team.
"""

labels = ["person", "date", "organization", "location"]

entities = model.predict_entities(text, labels, threshold=0.5)
```

Source: https://github.com/urchade/GLiNER/blob/main/README.md

## Links

- Repository: https://github.com/urchade/GLiNER
- Catalog entry: https://github.com/urchade/GLiNER
- Homepage: https://urchade.github.io/GLiNER
- Fetched: 2026-12-10

[Back to the showcase](README.md)
