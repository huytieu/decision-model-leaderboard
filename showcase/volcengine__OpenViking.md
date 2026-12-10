# volcengine/OpenViking

OpenViking · Scoring & ranking · 43,468 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Volcengine's agent context database ships a Jev rerank client that scores each candidate document with `jev-latest` against `api.typesafe.ai` and treats the returned probability as relevance.

From the catalog entry in `data/entries.json`.

## Use case

An agent developer stores knowledge, memory and skills in one context database. A Jev rerank client scores each candidate document and treats the returned probability as relevance.

Decision shape: score, ranking.

Source: https://github.com/volcengine/OpenViking/blob/main/README.md

## Screenshots

![DolphinBench, Hermes Agent 0.21.0 + GPT 5.6 Luna, tasks passed out of 600: OpenViking 475 (79.2%, median 33.6 s); Mem0 (open source) 424 (37.7 s); Hindsight 417 (55.3 s); Honcho 411 (44.7 s); Hermes built-in memory 394 (44.4 s); Supermemory 355 (52.7 s).](https://raw.githubusercontent.com/volcengine/OpenViking/main/docs/images/dolphinbench-light.svg)

![OpenViking Studio Filesystem: browse personal memories and resources](https://raw.githubusercontent.com/volcengine/OpenViking/main/docs/images/studio-filesystem.png)

Source: https://github.com/volcengine/OpenViking/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
uv tool install openviking --upgrade && openviking-server init
```

Source: https://github.com/volcengine/OpenViking/blob/main/README.md

## For coding agents

Adds a resource to OpenViking and then browses and searches it from the CLI.

```bash
ov status
ov add-resource https://github.com/volcengine/OpenViking
# Replace TASK_ID with the returned task_id; repeat until status is completed
ov task status TASK_ID
ov ls viking://resources/
ov tree viking://resources/volcengine -L 2
ov find "what is openviking"
ov grep "openviking" --uri viking://resources/volcengine/OpenViking/docs/en
```

Source: https://github.com/volcengine/OpenViking/blob/main/README.md

## Links

- Repository: https://github.com/volcengine/OpenViking
- Catalog entry: https://github.com/volcengine/OpenViking
- Homepage: https://openviking.ai
- Fetched: 2026-12-10

[Back to the showcase](README.md)
