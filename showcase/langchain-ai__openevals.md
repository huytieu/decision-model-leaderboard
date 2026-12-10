# langchain-ai/openevals

OpenEvals · Scoring & ranking · 1,268 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Ready-made LLM-as-judge evaluators; the open-source part of LangSmith evals.

From the catalog entry in `data/entries.json`.

## Use case

An LLM application developer writes an evaluator to grade outputs, for example whether a reply is concise. The evaluator returns a score and a comment.

Decision shape: yes/no.

Source: https://github.com/langchain-ai/openevals/blob/main/README.md

## Screenshots

![Terminal results](https://raw.githubusercontent.com/langchain-ai/openevals/main/static/img/pytest_output.png)

![LangSmith results](https://raw.githubusercontent.com/langchain-ai/openevals/main/static/img/langsmith_results.png)

Source: https://github.com/langchain-ai/openevals/blob/main/README.md

## Quickstart

From the README section "Quickstart":

```bash
pip install openevals
npm install openevals @langchain/core
export OPENAI_API_KEY="your_openai_api_key"
```

Source: https://github.com/langchain-ai/openevals/blob/main/README.md

## For coding agents

Creates an LLM-as-judge conciseness evaluator and calls it on an input and output.

```python
conciseness_evaluator = create_llm_as_judge(
    # CONCISENESS_PROMPT is just an f-string
    prompt=CONCISENESS_PROMPT,
    model="openai:gpt-5.6-sol",
)

inputs = "How is the weather in San Francisco?"
# These are fake outputs, in reality you would run your LLM-based system to get real outputs
outputs = "Thanks for asking! The current weather in San Francisco is sunny and 90 degrees."
# When calling an LLM-as-judge evaluator, parameters are formatted directly into the prompt
eval_result = conciseness_evaluator(
    inputs=inputs,
    outputs=outputs,
)
```

Source: https://github.com/langchain-ai/openevals/blob/main/README.md

## Links

- Repository: https://github.com/langchain-ai/openevals
- Catalog entry: https://github.com/langchain-ai/openevals
- Fetched: 2026-12-10

[Back to the showcase](README.md)
