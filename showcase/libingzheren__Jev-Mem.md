# libingzheren/Jev-Mem

Jev-Mem · Scoring & ranking · 295 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Unofficial agent memory system where Jev or local Laya controls memory organization, query routing, retrieval budgets, candidate scoring, and stopping while an LLM writes answers.

From the catalog entry in `data/entries.json`.

## Use case

An engineer gives a long-running agent a memory store. Jev or local Laya organizes memories, routes queries, scores candidates and decides when to stop, while an LLM writes the answer.

Decision shape: score.

Source: https://github.com/libingzheren/Jev-Mem/blob/main/README.md

## Screenshots

![Jev-Mem architecture: System-One control guides writing and retrieval over shared multi-relational memory, with System Two synthesizing the answer.](https://raw.githubusercontent.com/libingzheren/Jev-Mem/main/docs/figures/overall_structure.png)

Source: https://github.com/libingzheren/Jev-Mem/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m jev_mem.demo
```

Source: https://github.com/libingzheren/Jev-Mem/blob/main/README.md

## For coding agents

Builds the memory from observations and then queries it with a question.

```bash
python -m jev_mem --mode build --input examples/observations.json \
  --jev-config config/jev_mem.json --cache-dir ./jev_mem_cache/app

python -m jev_mem --mode query --question "What reminder does Mira prefer?" \
  --jev-config config/jev_mem.json --cache-dir ./jev_mem_cache/app
```

Source: https://github.com/libingzheren/Jev-Mem/blob/main/README.md

## Links

- Repository: https://github.com/libingzheren/Jev-Mem
- Catalog entry: https://github.com/libingzheren/Jev-Mem
- Fetched: 2026-12-10

[Back to the showcase](README.md)
