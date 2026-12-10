# SerendipityOneInc/instinct

Instinct · Hosted decision APIs · 18 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Training-free readouts of frozen Qwen3.8-27B and Qwen3.5-4B, plus a tuned 4B with open weights.

From the catalog entry in `data/entries.json`.

## Use case

A developer sends shared context and typed questions to an Instinct model. It returns a probability distribution over fixed candidates and generates zero output tokens.

Decision shape: yes/no, choice, score.

Source: https://github.com/SerendipityOneInc/instinct/blob/main/README.md

## Screenshots

![SerendipityOneInc/instinct GitHub card](https://opengraph.githubassets.com/1/SerendipityOneInc/instinct)

Source: https://github.com/SerendipityOneInc/instinct

## Quickstart

From the README section "Installation":

```bash
docker run --gpus all --shm-size=8g -it \
  -v ~/.cache/huggingface:/root/.cache/huggingface \
  nvcr.io/nvidia/pytorch:25.06-py3
git clone https://github.com/SerendipityOneInc/instinct.git
cd instinct
pip install -e ".[gpu]"
```

Source: https://github.com/SerendipityOneInc/instinct/blob/main/README.md

## For coding agents

Runs the tuned 4B model on a JSON request file from the command line.

```bash
instinct-decide --model instinct-tuned-4b \
  models/instinct-tuned-4b/examples/request.json
```

Source: https://github.com/SerendipityOneInc/instinct/blob/main/README.md

## Links

- Repository: https://github.com/SerendipityOneInc/instinct
- Catalog entry: https://github.com/SerendipityOneInc/instinct
- Homepage: https://instinct.zoowork.ai
- Fetched: 2026-12-10

[Back to the showcase](README.md)
