# pydantic/pydantic-ai

Pydantic AI · SDKs & integrations · 21,624 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Python agent framework typed end to end with Pydantic outputs; documents a System One model provider.

From the catalog entry in `data/entries.json`.

## Use case

A developer builds a typed Python agent whose output is a validated model, such as a sentiment label plus a score. The README also documents a System One model provider.

Source: https://github.com/pydantic/pydantic-ai/blob/main/README.md

## Screenshots

![pydantic/pydantic-ai homepage](media/pydantic__pydantic-ai.png)

Source: https://pydantic.dev/pydantic-ai

## For coding agents

Defines a typed agent output with a label and a score.

```python
from typing import Literal

from pydantic import BaseModel, Field

from pydantic_ai import Agent, RunContext


class Sentiment(BaseModel):
    label: Literal['positive', 'negative', 'neutral']
    score: float = Field(ge=-1, le=1)


agent = Agent('openai:gpt-6.1-sol', output_type=Sentiment)
```

Source: https://github.com/pydantic/pydantic-ai/blob/main/README.md

## Links

- Repository: https://github.com/pydantic/pydantic-ai
- Catalog entry: https://github.com/pydantic/pydantic-ai
- Homepage: https://pydantic.dev/pydantic-ai
- Fetched: 2026-12-10

[Back to the showcase](README.md)
