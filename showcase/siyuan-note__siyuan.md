# siyuan-note/siyuan

SiYuan · Classification & routing · 47,632 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Privacy-first personal knowledge management system featuring native Jev decision model integration for high-speed document classification, flashcard intent categorization, and automated tag routing.

From the catalog entry in `data/entries.json`.

## Use case

A person keeps notes in a privacy-first knowledge system. Jev decision models classify documents, categorize flashcard intent, and route tags.

Source: https://github.com/siyuan-note/siyuan/blob/master/README.md

## Screenshots

![feature0.png](https://raw.githubusercontent.com/siyuan-note/siyuan/master/screenshots/feature0.png)

![feature5-1.png](https://raw.githubusercontent.com/siyuan-note/siyuan/master/screenshots/feature5-1.png)

![SiYuan Arch](https://raw.githubusercontent.com/siyuan-note/siyuan/master/screenshots/SiYuan_Arch.svg)

Source: https://github.com/siyuan-note/siyuan/blob/master/README.md

## Quickstart

From the README section "Quick Start":

```bash
# List all notebooks
siyuan notebook list -w ~/SiYuan

# Full-text search with JSON output
siyuan search "keyword" -w ~/SiYuan -f json

# Search inside asset files (PDF/Word/Excel/txt etc.)
siyuan search "phrase" --asset -w ~/SiYuan
siyuan search "phrase" --asset --ext pdf --ext docx -w ~/SiYuan

# Export a document as Markdown
siyuan export md --id <block-id> -w ~/SiYuan
```

Source: https://github.com/siyuan-note/siyuan/blob/master/README.md

## For coding agents

Starts the SiYuan server in Docker.

```bash
docker run -d \
  -v workspace_dir_host:workspace_dir_container \
  -p 6806:6806 \
  -e PUID=1001 -e PGID=1002 \
  b3log/siyuan \
  serve \
  --workspace=workspace_dir_container \
  --accessAuthCode="${AuthCode:?Set AuthCode}"
```

Source: https://github.com/siyuan-note/siyuan/blob/master/README.md

## Links

- Repository: https://github.com/siyuan-note/siyuan
- Catalog entry: https://github.com/siyuan-note/siyuan
- Homepage: https://b3log.org/siyuan
- Fetched: 2026-12-10

[Back to the showcase](README.md)
