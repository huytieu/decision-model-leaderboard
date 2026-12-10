# ggml-org/llama.cpp

llama.cpp /v1/systemone decision models support · Inference engines & runtimes · 138,520 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> llama-server gained a /v1/systemone API with a decision head driven by GGUF metadata (PR #29818, merged 2026-10-02). Initial models: laya, julia-1, lev, openjev (+vision), kev; Clef was a follow-up. The decision-models collection has 16 GGUFs (14 ggml-org, 2 LiquidAI); OpenJev weights are CC BY-NC 4.0.

From the catalog entry in `data/entries.json`.

## Use case

A developer starts llama-server with the /v1/systemone decision head, which GGUF metadata drives. Initial models include laya, julia-1, lev, openjev and kev.

Source: https://github.com/ggml-org/llama.cpp/blob/master/README.md

## Screenshots

![Llama Chat, the built-in chat app, against `llama serve` running Qwen 3.6](https://github.com/user-attachments/assets/b402f972-2e32-4def-8771-8d849f08cf2e)

![VLM session with `llama cli`](https://github.com/user-attachments/assets/88726b48-1713-48aa-a525-95a02e78afc4)

Source: https://github.com/ggml-org/llama.cpp/blob/master/README.md

## Quickstart

From the README section "Quick start":

```
# curl
curl -LsSf https://llama.app/install.sh | sh

# powershell
irm https://llama.app/install.ps1 | iex
# Download and run a model directly from Hugging Face
llama cli -hf ggml-org/Qwen3.5-0.8B-GGUF

# Launch OpenAI-compatible API server
llama serve -hf ggml-org/Qwen3.5-0.8B-GGUF
```

Source: https://github.com/ggml-org/llama.cpp/blob/master/README.md

## For coding agents

Launches the OpenAI-compatible llama.cpp server from a Hugging Face GGUF model.

```sh
llama serve -hf ggml-org/Qwen3.5-0.8B-GGUF
```

Source: https://github.com/ggml-org/llama.cpp/blob/master/README.md

## Links

- Repository: https://github.com/ggml-org/llama.cpp
- Catalog entry: https://github.com/ggml-org/llama.cpp/pull/29818
- Homepage: https://llama.app
- Fetched: 2026-12-10

[Back to the showcase](README.md)
