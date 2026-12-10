# StartLuxLabs/StartLux-Prism

StartLux-Prism · Inference engines & runtimes · 563 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> StartLux's GGUF int8/4-bit engine serving its Decision family on `/v1/systemone`.

From the catalog entry in `data/entries.json`.

## Use case

An operator serves StartLux-Decision GGUF models on NVIDIA GPUs with StartLux-Prism. It turns each question into a probability for every option.

Source: https://github.com/StartLuxLabs/StartLux-Prism/blob/main/README.md

## Screenshots

![StartLux-Prism and vLLM side by side, answering 24 questions about one warehouse video](https://raw.githubusercontent.com/StartLuxLabs/StartLux-Prism/main/docs/images/video-live-360p.gif)

Source: https://github.com/StartLuxLabs/StartLux-Prism/blob/main/README.md

## Quickstart

From the README section "Installation":

```bash
git clone https://github.com/StartLuxLabs/StartLux-Prism && cd StartLux-Prism
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt     # PyTorch 2.14.1 for CUDA 13, Triton, nvcc 13.0
source scripts/cuda_env.sh          # nvcc from pip as CUDA_HOME (in every new shell)
pip install -r requirements-cu12.txt
export CUDA_HOME=/usr/local/cuda    # a CUDA 12 toolkit (in every new shell)
```

Source: https://github.com/StartLuxLabs/StartLux-Prism/blob/main/README.md

## For coding agents

Starts the StartLux-Prism server on a downloaded GGUF model.

```bash
python -m startlux_prism.server --gguf $G --model-dir $M --port 8092    # ready when it prints "Ready"
```

Source: https://github.com/StartLuxLabs/StartLux-Prism/blob/main/README.md

## Links

- Repository: https://github.com/StartLuxLabs/StartLux-Prism
- Catalog entry: https://github.com/StartLuxLabs/StartLux-Prism
- Homepage: https://huggingface.co/startlux-models
- Fetched: 2026-12-10

[Back to the showcase](README.md)
