# openai/openai-python

OpenAI Python SDK (decisions) · SDKs & integrations · 32,335 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Official OpenAI Python library; src/openai/resources/decisions.py supports the Decisions API with model gpt-6-luna.

From the catalog entry in `data/entries.json`.

## Use case

A developer calls OpenAI models from Python through the responses API. The library also supports the Decisions API in src/openai/resources/decisions.py with model gpt-6-luna.

Source: https://github.com/openai/openai-python/blob/main/README.md

## Screenshots

![openai/openai-python GitHub card](https://opengraph.githubassets.com/1/openai/openai-python)

Source: https://github.com/openai/openai-python

## Quickstart

From the README section "Installation":

```sh
# install from PyPI
pip install openai
```

Source: https://github.com/openai/openai-python/blob/main/README.md

## For coding agents

Creates a response with the OpenAI Python client.

```python
import os
from openai import OpenAI

client = OpenAI(
    # This is the default and can be omitted
    api_key=os.environ.get("OPENAI_API_KEY"),
)

response = client.responses.create(
    model="gpt-6.2-sol",
    instructions="You are a coding assistant that talks like a pirate.",
    input="How do I check if a Python object is an instance of a class?",
)

print(response.output_text)
```

Source: https://github.com/openai/openai-python/blob/main/README.md

## Links

- Repository: https://github.com/openai/openai-python
- Catalog entry: https://github.com/openai/openai-python
- Homepage: https://pypi.org/project/openai/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
