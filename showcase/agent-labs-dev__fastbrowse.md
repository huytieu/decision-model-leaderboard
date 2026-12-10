# agent-labs-dev/fastbrowse

fastbrowse · Agent decisions · 237 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Jev picks each action from what is on the page while an LLM reads and plans.

From the catalog entry in `data/entries.json`.

## Use case

A user asks a browser agent a question about a web page. Jev, a choice model, answers the questions code gates on, such as whether a click is irreversible.

Decision shape: choice.

Source: https://github.com/agent-labs-dev/fastbrowse/blob/main/README.md

## Screenshots

![fastbrowse signing in to Sauce Demo, adding a backpack and a bike light to the cart, checking out as Ada Lovelace, and answering with the order total cited to the page](https://raw.githubusercontent.com/agent-labs-dev/fastbrowse/main/docs/assets/demo.gif)

![The run opens its start page; each turn indexes the page, the LLM names the actions to take, code gates them and acts; done quotes the page word for word, and the answer cites every claim.](https://raw.githubusercontent.com/agent-labs-dev/fastbrowse/main/assets/architecture.svg)

Source: https://github.com/agent-labs-dev/fastbrowse/blob/main/README.md

## Quickstart

From the README section "Quickstart":

```sh
export OPENROUTER_API_KEY=...
uvx fastbrowse "What is the title of the top story right now?" --start https://news.ycombinator.com/
```

Source: https://github.com/agent-labs-dev/fastbrowse/blob/main/README.md

## For coding agents

Runs fastbrowse with a question and a start URL.

```sh
export OPENROUTER_API_KEY=...
uvx fastbrowse "What is the title of the top story right now?" --start https://news.ycombinator.com/
```

Source: https://github.com/agent-labs-dev/fastbrowse/blob/main/README.md

## Links

- Repository: https://github.com/agent-labs-dev/fastbrowse
- Catalog entry: https://github.com/agent-labs-dev/fastbrowse
- Fetched: 2026-12-10

[Back to the showcase](README.md)
