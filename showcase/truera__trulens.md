# truera/trulens

TruLens · Evaluation & benchmarks · 3,719 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Evaluation and tracking for LLM experiments and agents with feedback functions.

From the catalog entry in `data/entries.json`.

## Use case

A developer instruments an app and scores each step with LLM judges that explain themselves. Teams compare app versions on score, latency and cost to choose which to ship.

Source: https://github.com/truera/trulens/blob/main/README.md

## Screenshots

![TruLens trace waterfall](https://www.trulens.org/assets/images/home/trace.png)

![TruLens leaderboard](https://www.trulens.org/assets/images/home/leaderboard.png)

Source: https://github.com/truera/trulens/blob/main/README.md

## Quickstart

From the README section "Installation and Setup":

```bash
pip install trulens
pip install trulens trulens-providers-openai   # OpenAI / Azure OpenAI
pip install trulens trulens-providers-orcarouter  # OrcaRouter (OpenAI-compatible gateway)
pip install trulens trulens-providers-litellm  # LiteLLM (Anthropic, Cohere, Mistral, …)
pip install trulens trulens-providers-google   # Google Gemini
pip install trulens trulens-providers-bedrock  # AWS Bedrock
pip install trulens trulens-providers-cortex   # Snowflake Cortex
pip install trulens trulens-providers-huggingface  # HuggingFace
pip install trulens trulens-providers-langchain    # LangChain models
pip install trulens trulens-apps-langchain    # LangChain / LangGraph
pip install trulens trulens-apps-llamaindex  # LlamaIndex
```

Source: https://github.com/truera/trulens/blob/main/README.md

## For coding agents

Records an app query so it is evaluated as the app runs.

```python
# Inline — evaluate as the app runs
with tru_recorder as recording:
    response = my_app.query("What is TruLens?")
```

Source: https://github.com/truera/trulens/blob/main/README.md

## Links

- Repository: https://github.com/truera/trulens
- Catalog entry: https://github.com/truera/trulens
- Homepage: https://www.trulens.org/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
