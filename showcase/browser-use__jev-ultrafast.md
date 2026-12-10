# browser-use/jev-ultrafast

Jev Ultrafast · Browser & OS action · 24,973 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Browser agent from Browser Use. Jev picks an operation and a DOM element in one request; a small LLM writes text only for `TYPE_TEXT`.

From the catalog entry in `data/entries.json`.

## Use case

A user gives a browser agent one goal, such as finding one-way flights on a travel site. Jev picks an operation and a numbered page element in a single request.

Decision shape: choice.

Source: https://github.com/browser-use/jev-ultrafast/blob/main/README.md

## Screenshots

![browser-use/jev-ultrafast homepage](media/browser-use__jev-ultrafast.png)

Source: https://browser-use.com

## For coding agents

Runs a browser task with the Agent class and prints status for each step.

```python
from jev_ultrafast import Agent

with Agent(
    "https://www.google.com/travel/flights?hl=en",
    "Find one-way flights from Zurich to London on September 20, 2026, "
    "for one adult in economy. Stop when matching flight options are visible.",
) as agent:
    for state in agent.run():
        print(state["elapsed_ms"], state["status"])
```

Source: https://github.com/browser-use/jev-ultrafast/blob/main/README.md

## Links

- Repository: https://github.com/browser-use/jev-ultrafast
- Catalog entry: https://github.com/browser-use/jev-ultrafast
- Homepage: https://browser-use.com
- Fetched: 2026-12-10

[Back to the showcase](README.md)
