# guidance-ai/guidance

Guidance · SDKs & integrations · 21,835 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Language for controlling LLM output with constraints and interleaved generation.

From the catalog entry in `data/entries.json`.

## Use case

A developer constrains a model to pick one of fixed options, such as the letter of a multiple-choice answer. Guidance also supports regex and grammar constraints during generation.

Decision shape: choice.

Source: https://github.com/guidance-ai/guidance/blob/main/README.md

## Screenshots

![Guidance widget showing HTML generation](https://raw.githubusercontent.com/guidance-ai/guidance/main/docs/figures/widget_basic_example_20250703.png)

![Guidance widget showing HTML generation with token fast-forwarding](https://raw.githubusercontent.com/guidance-ai/guidance/main/docs/figures/widget_make_html_20250703.png)

Source: https://github.com/guidance-ai/guidance/blob/main/README.md

## Quickstart

From the README section "Install":

```bash
pip install guidance
```

Source: https://github.com/guidance-ai/guidance/blob/main/README.md

## For coding agents

Forces the model to select one of four letters.

```python
with assistant():
    lm += select(["A", "B", "C", "D"], name="model_selection")
```

Source: https://github.com/guidance-ai/guidance/blob/main/README.md

## Links

- Repository: https://github.com/guidance-ai/guidance
- Catalog entry: https://github.com/guidance-ai/guidance
- Fetched: 2026-12-10

[Back to the showcase](README.md)
