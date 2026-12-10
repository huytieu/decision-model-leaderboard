# langchain-ai/langchain

LangChain (langchain-ai) · SDKs & integrations · 150,605 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Python `TypeSafeClassifier` Runnable with batched typed questions plus model-routing and risky-tool middleware.

From the catalog entry in `data/entries.json`.

## Use case

An agent developer builds on LangChain and swaps model providers through one interface. A TypeSafeClassifier Runnable sends batched typed questions, and middleware handles model routing and risky tools.

Source: https://github.com/langchain-ai/langchain/blob/master/README.md

## Screenshots

![langchain-ai/langchain homepage](media/langchain-ai__langchain.png)

Source: https://docs.langchain.com/langchain/

## Quickstart

From the README section "Quickstart":

```
uv add langchain
from langchain.chat_models import init_chat_model

model = init_chat_model("openai:gpt-5.5")
result = model.invoke("Hello, world!")
```

Source: https://github.com/langchain-ai/langchain/blob/master/README.md

## For coding agents

Initializes a chat model and invokes it.

```python
from langchain.chat_models import init_chat_model

model = init_chat_model("openai:gpt-5.5")
result = model.invoke("Hello, world!")
```

Source: https://github.com/langchain-ai/langchain/blob/master/README.md

## Links

- Repository: https://github.com/langchain-ai/langchain
- Catalog entry: https://github.com/langchain-ai/langchain
- Homepage: https://docs.langchain.com/langchain/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
