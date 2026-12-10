# vibrantlabsai/ragas

Ragas · Evaluation & benchmarks · 16,583 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Evaluation toolkit for LLM apps focused on RAG metrics; repo moved from explodinggradients.

From the catalog entry in `data/entries.json`.

## Use case

A developer scores an LLM app's output with a DiscreteMetric whose allowed values are accurate and inaccurate. The metric returns a value and a reason for each response.

Source: https://github.com/vibrantlabsai/ragas/blob/main/README.md

## Screenshots

![vibrantlabsai/ragas homepage](media/vibrantlabsai__ragas.png)

Source: https://docs.ragas.io

## Quickstart

From the README section ":shield: Installation":

```bash
pip install ragas
pip install git+https://github.com/vibrantlabsai/ragas
```

Source: https://github.com/vibrantlabsai/ragas/blob/main/README.md

## For coding agents

Scores a response with the metric and prints the value and reason.

```python
# Score your application's output
async def main():
    score = await metric.ascore(
        llm=llm,
        response="The summary of the text is..."
    )
    print(f"Score: {score.value}")  # 'accurate' or 'inaccurate'
    print(f"Reason: {score.reason}")
```

Source: https://github.com/vibrantlabsai/ragas/blob/main/README.md

## Links

- Repository: https://github.com/vibrantlabsai/ragas
- Catalog entry: https://github.com/vibrantlabsai/ragas
- Homepage: https://docs.ragas.io
- Fetched: 2026-12-10

[Back to the showcase](README.md)
