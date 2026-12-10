# prometheus-eval/prometheus-eval

Prometheus-Eval · Scoring & ranking · 1,127 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Open judge models and library for grading LLM responses.

From the catalog entry in `data/entries.json`.

## Use case

An evaluation engineer grades LLM responses against a rubric with an open judge model. Absolute grading returns a score of 1 to 5 plus feedback.

Decision shape: score.

Source: https://github.com/prometheus-eval/prometheus-eval/blob/main/README.md

## Screenshots

![finegrained-eval](https://raw.githubusercontent.com/prometheus-eval/prometheus-eval/main/assets/finegrained_eval.png)

![formats](https://raw.githubusercontent.com/prometheus-eval/prometheus-eval/main/assets/formats.png)

Source: https://github.com/prometheus-eval/prometheus-eval/blob/main/README.md

## Quickstart

From the README section "🔧 Installation":

```shell
pip install prometheus-eval
```

Source: https://github.com/prometheus-eval/prometheus-eval/blob/main/README.md

## For coding agents

Calls the judge to grade one response against a rubric and prints feedback and score.

```python
feedback, score = judge.single_absolute_grade(
    instruction=instruction,
    response=response,
    rubric=score_rubric,
    reference_answer=reference_answer
)

print("Feedback:", feedback)
print("Score:", score)
```

Source: https://github.com/prometheus-eval/prometheus-eval/blob/main/README.md

## Links

- Repository: https://github.com/prometheus-eval/prometheus-eval
- Catalog entry: https://github.com/prometheus-eval/prometheus-eval
- Fetched: 2026-12-10

[Back to the showcase](README.md)
