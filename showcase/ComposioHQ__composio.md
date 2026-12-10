# ComposioHQ/composio

Composio · SDKs & integrations · 31,540 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> TypeSafe provider that shortlists tools, selects one from a bounded set, maps closed-set arguments, and exposes confidence and destructive-action gates.

From the catalog entry in `data/entries.json`.

## Use case

An agent developer gives an agent per-user access to 1000+ toolkits. A TypeSafe provider shortlists tools, selects one from a bounded set, and applies confidence and destructive-action gates.

Decision shape: choice.

Source: https://github.com/ComposioHQ/composio/blob/next/README.md

## Screenshots

![ComposioHQ/composio homepage](media/ComposioHQ__composio.png)

Source: https://docs.composio.dev

## For coding agents

Creates a user session and hands its tools to an agent.

```python
from composio import Composio
from composio_openai_agents import OpenAIAgentsProvider
from agents import Agent, Runner

composio = Composio(provider=OpenAIAgentsProvider())

# Each session is scoped to one of your users
session = composio.create(user_id="user_123")
tools = session.tools()

agent = Agent(
    name="Personal Assistant",
    instructions="You are a helpful assistant. Use Composio tools to take action.",
    tools=tools,
)
```

Source: https://github.com/ComposioHQ/composio/blob/next/README.md

## Links

- Repository: https://github.com/ComposioHQ/composio
- Catalog entry: https://github.com/ComposioHQ/composio
- Homepage: https://docs.composio.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
