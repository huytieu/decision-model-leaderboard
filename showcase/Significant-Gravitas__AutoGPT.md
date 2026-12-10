# Significant-Gravitas/AutoGPT

AutoGPT · Agent decisions · 188,410 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Open-source autonomous agent platform featuring first-class TypeSafe Jev decision blocks for typed routing, filtering, scoring, and confidence-gated next-action dispatching.

From the catalog entry in `data/entries.json`.

## Use case

A team briefs AutoGPT specialists in plain English and lets Otto coordinate the work. Per the catalog, Jev decision blocks handle typed routing, filtering, scoring and confidence-gated next actions.

Decision shape: choice, score.

Source: https://github.com/Significant-Gravitas/AutoGPT/blob/master/README.md

## Screenshots

![Significant-Gravitas/AutoGPT homepage](media/Significant-Gravitas__AutoGPT.png)

Source: https://agpt.co

## For coding agents

Runs the AutoGPT container for self-hosting.

```bash
docker run -d \
  --name autogpt \
  --restart unless-stopped \
  --shm-size 2g \
  --ulimit nofile=65536:65536 \
  --log-driver json-file \
  --log-opt max-size=50m \
  --log-opt max-file=5 \
  -p 127.0.0.1:3000:3000 \
  -e AUTOGPT_PUBLIC_URL=http://localhost:3000 \
  -v autogpt-data:/data \
  significantgravitas/autogpt:latest
```

Source: https://github.com/Significant-Gravitas/AutoGPT/blob/master/README.md

## Links

- Repository: https://github.com/Significant-Gravitas/AutoGPT
- Catalog entry: https://github.com/Significant-Gravitas/AutoGPT
- Homepage: https://agpt.co
- Fetched: 2026-12-10

[Back to the showcase](README.md)
