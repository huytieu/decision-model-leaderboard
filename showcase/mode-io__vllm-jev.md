# mode-io/vllm-jev

vllm-jev · Inference engines & runtimes · 1,061 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Mode's native vLLM serving for Jev and decision models, with prefill-only letter-logit scoring inside vLLM rather than an adapter shim.

From the catalog entry in `data/entries.json`.

## Use case

An operator serves a Jev-style decision model such as Open-Jev-2B with vllm-jev on Linux or Apple Silicon. It scores candidate branches through prefill inside vLLM.

Source: https://github.com/mode-io/vllm-jev/blob/main/README.md

## Screenshots

![Valen answering 24 questions about an archery video: No vLLM Jev and vLLM Jev](https://raw.githubusercontent.com/mode-io/vllm-jev/main/docs/assets/valen-video-live.gif)

![Five live Valen Sokoban games: No vLLM Jev and vLLM Jev](https://raw.githubusercontent.com/mode-io/vllm-jev/main/docs/assets/valen-sokoban-five-live.gif)

![Live Open-Jev-2B text decisions: No vLLM Jev and vLLM Jev](https://raw.githubusercontent.com/mode-io/vllm-jev/main/docs/assets/open-jev-2b-parallel-text-live.gif)

Source: https://github.com/mode-io/vllm-jev/blob/main/README.md

## Quickstart

From the README section "Getting Started":

```
uv pip install '.[cuda]'
vllm-jev serve ZefanCai/Open-Jev-2B
source scripts/install_mac.sh
vllm-jev serve Valen-Team/Valen-Preview-0923
.\.venv-windows-legacy\Scripts\vllm-jev.exe serve convaiinnovations/laya --cpu-threads 4
CUDA_VISIBLE_DEVICES=0 vllm-jev serve ZefanCai/Open-Jev-2B \
  --gpu-memory-utilization 0.90 --port 8795
```

Source: https://github.com/mode-io/vllm-jev/blob/main/README.md

## For coding agents

Starts the vllm-jev server for the Open-Jev-2B model.

```bash
vllm-jev serve ZefanCai/Open-Jev-2B
```

Source: https://github.com/mode-io/vllm-jev/blob/main/README.md

## Links

- Repository: https://github.com/mode-io/vllm-jev
- Catalog entry: https://github.com/mode-io/vllm-jev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
