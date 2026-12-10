# StartLuxLabs/StartLux-Decision

StartLux-Decision · Open decision models · 1,871 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> StartLux's typed decision models in five dense sizes (0.8B to 27B) and a 35B-A3B mixture of experts, reading text, JSON, or images up to 256K tokens behind `/v1/systemone`.

From the catalog entry in `data/entries.json`.

## Use case

A developer sends text, JSON or images plus typed questions to a StartLux-Decision server. It returns a probability for every option of every question.

Decision shape: choice, yes/no, score.

Source: https://github.com/StartLuxLabs/StartLux-Decision/blob/main/README.md

## Screenshots

![Coast Guard helicopter rescue](https://raw.githubusercontent.com/StartLuxLabs/StartLux-Decision/main/v1/media/rescue_harvey_27b.gif)

![Chess against Jev 1.13](https://raw.githubusercontent.com/StartLuxLabs/StartLux-Decision/main/v1/media/chess_27b_scotch_vs_jev.gif)

![Super Mario Bros.](https://raw.githubusercontent.com/StartLuxLabs/StartLux-Decision/main/v1/media/mario_1-1_27b.gif)

Source: https://github.com/StartLuxLabs/StartLux-Decision/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
git clone https://github.com/StartLuxLabs/StartLux-Prism.git
cd StartLux-Prism
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt     # PyTorch 2.14.1 for CUDA 13, Triton, nvcc 13.0
source scripts/cuda_env.sh          # nvcc from pip as CUDA_HOME (in every new shell)
M=~/models/StartLux-Decision-v1.1-27B-AutoThink-GGUF
hf download startlux-models/StartLux-Decision-v1.1-27B-AutoThink-GGUF \
  StartLux-Decision-v1.1-27B-AutoThink-Q8_0.gguf --local-dir $M
hf download startlux-models/StartLux-Decision-v1.1-27B-AutoThink --exclude "*.safetensors" --local-dir $M
python -m startlux_prism.server --gguf $M/StartLux-Decision-v1.1-27B-AutoThink-Q8_0.gguf --model-dir $M --port 8090
```

Source: https://github.com/StartLuxLabs/StartLux-Decision/blob/main/README.md

## For coding agents

Serves the 4B AutoThink model behind the /v1/systemone API with vLLM.

```bash
startlux-decide serve --model models/StartLux-Decision-v1.1-4B-AutoThink --launch-vllm --gpus 0,1,2,3 --port 8090
```

Source: https://github.com/StartLuxLabs/StartLux-Decision/blob/main/README.md

## Links

- Repository: https://github.com/StartLuxLabs/StartLux-Decision
- Catalog entry: https://github.com/StartLuxLabs/StartLux-Decision
- Homepage: https://decision.startlux.com/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
