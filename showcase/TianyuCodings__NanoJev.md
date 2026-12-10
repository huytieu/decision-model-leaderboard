# TianyuCodings/NanoJev

NanoJev · Open decision models · 2,637 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> 0.6B parallel decision model: state and questions in, a full distribution out, no decoded text.

From the catalog entry in `data/entries.json`.

## Use case

A developer drives game agents such as Maze and Snake with NanoJev. A state and questions go in, and a full probability distribution comes out.

Source: https://github.com/TianyuCodings/NanoJev/blob/main/README.md

## Screenshots

![NanoJev eliminates the target with one shot while Jev and Untuned Qwen fail, shown side by side on the same game clock](https://raw.githubusercontent.com/TianyuCodings/NanoJev/main/assets/basic_unified_autoplay.gif)

![Jev, current NanoJev and Untuned Qwen explore the same 50×50 maze in the live three-panel viewer](https://raw.githubusercontent.com/TianyuCodings/NanoJev/main/assets/maze_unified_autoplay.gif)

Source: https://github.com/TianyuCodings/NanoJev/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
git clone https://github.com/TianyuCodings/NanoJev.git
cd NanoJev
python -m pip install -r requirements-toy.txt huggingface_hub
```

Source: https://github.com/TianyuCodings/NanoJev/blob/main/README.md

## For coding agents

Starts the local decision server from a downloaded NanoJev checkpoint.

```bash
python scripts/serve_decisions.py \
  --checkpoint-dir checkpoints/NanoJev-unified \
  --web-root web --port 8765 --disable-native-triton
```

Source: https://github.com/TianyuCodings/NanoJev/blob/main/README.md

## Links

- Repository: https://github.com/TianyuCodings/NanoJev
- Catalog entry: https://github.com/TianyuCodings/NanoJev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
