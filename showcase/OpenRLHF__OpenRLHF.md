# OpenRLHF/OpenRLHF

OpenRLHF · Scoring & ranking · 10,214 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Ray-based RLHF and agentic RL framework (PPO, DAPO, REINFORCE++), includes reward model training.

From the catalog entry in `data/entries.json`.

## Use case

An ML engineer runs RLHF or agentic RL with PPO, DAPO or REINFORCE++ on a Ray cluster. The framework also trains reward models.

Source: https://github.com/OpenRLHF/OpenRLHF/blob/main/README.md

## Screenshots

![OpenRLHF Architecture (Ray + vLLM)](https://raw.githubusercontent.com/OpenRLHF/OpenRLHF/main/docs/openrlhf_architecture.svg)

Source: https://github.com/OpenRLHF/OpenRLHF/blob/main/README.md

## Quickstart

From the README section "Installation":

```bash
# 1. Launch Docker container
docker run --runtime=nvidia -it --rm --shm-size="10g" --cap-add=SYS_ADMIN \
  -e PIP_BREAK_SYSTEM_PACKAGES=1 -v $PWD:/openrlhf pytorch/pytorch:2.14.0-cuda13.0-cudnn9-devel bash

# 2. Install OpenRLHF (choose one)
pip install openrlhf                    # Basic
pip install openrlhf[vllm]              # + vLLM 0.34.0 (recommended)
pip install openrlhf[vllm_latest]       # + Latest vLLM
pip install openrlhf[vllm,ring,liger]   # + All optimizations
git clone https://github.com/OpenRLHF/OpenRLHF.git
cd OpenRLHF
pip install -e .
```

Source: https://github.com/OpenRLHF/OpenRLHF/blob/main/README.md

## Links

- Repository: https://github.com/OpenRLHF/OpenRLHF
- Catalog entry: https://github.com/OpenRLHF/OpenRLHF
- Homepage: https://openrlhf.readthedocs.io/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
