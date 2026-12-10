# deepopen-com/deepopen

DeepOpen · Open decision models · 2,838 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Evaluates predefined questions over text or JSON and returns labels, scores and probabilities without generating text, with benchmark tables in the README rather than claims.

From the catalog entry in `data/entries.json`.

## Use case

A support team classifies an incoming request, such as a duplicate charge, into a department with DeepOpen. It returns labels, scores and probabilities and generates no text.

Decision shape: choice, score.

Source: https://github.com/deepopen-com/deepopen/blob/main/README.md

## Screenshots

![BANKING77 benchmark comparison: DeepOpen SAM 94.1234%, alongside selected published reference results](https://raw.githubusercontent.com/deepopen-com/deepopen/main/assets/banking77-hf-comparison.png)

![CLINC150 benchmark comparison: DeepOpen ensemble 98.0222%, alongside selected published reference results](https://raw.githubusercontent.com/deepopen-com/deepopen/main/assets/clinc150-hf-comparison.png)

Source: https://github.com/deepopen-com/deepopen/blob/main/README.md

## Quickstart

From the README section "Installation":

```bash
python -m pip install "git+https://github.com/deepopen-com/deepopen.git"
python -c "import deepopen; print(deepopen.__version__)"
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install "git+https://github.com/deepopen-com/deepopen.git"
```

Source: https://github.com/deepopen-com/deepopen/blob/main/README.md

## For coding agents

Runs a prediction on a request body and prints the department answer.

```python
result = agent.predict(
    {"body": "I was charged twice. Please refund the duplicate payment."},
    questions,
)
print(result["answers"]["department"])
```

Source: https://github.com/deepopen-com/deepopen/blob/main/README.md

## Links

- Repository: https://github.com/deepopen-com/deepopen
- Catalog entry: https://github.com/deepopen-com/deepopen
- Homepage: www.deepopen.com
- Fetched: 2026-12-10

[Back to the showcase](README.md)
