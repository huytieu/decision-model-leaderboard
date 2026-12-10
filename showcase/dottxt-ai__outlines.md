# dottxt-ai/outlines

Outlines · SDKs & integrations · 16,040 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Structured generation constrained by regex, JSON schema or grammar.

From the catalog entry in `data/entries.json`.

## Use case

A developer classifies text into fixed labels such as Positive, Negative or Neutral with a typed output. Outlines also handles yes/no answers with Literal and support-ticket triage.

Decision shape: yes/no, choice.

Source: https://github.com/dottxt-ai/outlines/blob/main/README.md

## Screenshots

![screenshot](https://raw.githubusercontent.com/dottxt-ai/outlines/main/docs/assets/images/install.png)

![screenshot](https://raw.githubusercontent.com/dottxt-ai/outlines/main/docs/assets/images/use_philosophy.png)

Source: https://github.com/dottxt-ai/outlines/blob/main/README.md

## Quickstart

From the README section "1. Install outlines":

```
pip install outlines
```

Source: https://github.com/dottxt-ai/outlines/blob/main/README.md

## For coding agents

Classifies text into one of three labels.

```python
# Simple classification
sentiment = model(
    "Analyze: 'This product completely changed my life!'",
    Literal["Positive", "Negative", "Neutral"]
)
print(sentiment)  # "Positive"
```

Source: https://github.com/dottxt-ai/outlines/blob/main/README.md

## Links

- Repository: https://github.com/dottxt-ai/outlines
- Catalog entry: https://github.com/dottxt-ai/outlines
- Homepage: https://dottxt-ai.github.io/outlines/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
