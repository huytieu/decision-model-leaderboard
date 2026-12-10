# TheoLeeCJ/SemIf-OpenJev

SemIf · Open decision models · 5,029 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> An independent study of typed option readout from frozen open models, with shared-prefix experiments and a WebGPU demo.

From the catalog entry in `data/entries.json`.

## Use case

An agent developer scores a routing decision, such as which queue handles a request, with a frozen Qwen3.5-4B. The model returns a probability for each option.

Decision shape: choice.

Source: https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/master/README.md

## Screenshots

![Measured replay: typed decisions appear together while JSON streams token by token](https://raw.githubusercontent.com/TheoLeeCJ/SemIf-OpenJev/master/demo/assets/semif-phase1-replay.gif)

![Some AI company asks you to join a waitlist; SemIf runs in your browser today](https://raw.githubusercontent.com/TheoLeeCJ/SemIf-OpenJev/master/assets/semif-no-waitlist.png)

Source: https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/master/README.md

## Quickstart

From the README section "Quick start":

```bash
python -m venv .venv
. .venv/bin/activate
export HF_HOME=/path/to/large-drive/huggingface
pip install -e '.[test]'
CUDA_VISIBLE_DEVICES=0 semif-score \
  --mode direct \
  --model Qwen/Qwen3.5-4B \
  --revision 851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a \
  --input examples/decisions.jsonl \
  --output results.jsonl
```

Source: https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/master/README.md

## For coding agents

Scores a JSONL file of decisions with the semif-score command.

```bash
CUDA_VISIBLE_DEVICES=0 semif-score \
  --mode direct \
  --model Qwen/Qwen3.5-4B \
  --revision 851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a \
  --input examples/decisions.jsonl \
  --output results.jsonl
```

Source: https://github.com/TheoLeeCJ/SemIf-OpenJev/blob/master/README.md

## Links

- Repository: https://github.com/TheoLeeCJ/SemIf-OpenJev
- Catalog entry: https://github.com/TheoLeeCJ/SemIf
- Homepage: openjev.com
- Fetched: 2026-12-10

[Back to the showcase](README.md)
