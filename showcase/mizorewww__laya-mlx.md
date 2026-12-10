# mizorewww/laya-mlx

laya-mlx · Inference engines & runtimes · 7,151 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Independent MLX port of the Laya checkpoints that runs typed decisions natively on Apple Silicon, and zero output tokens, with no PyTorch, Transformers runtime, or cloud API.

From the catalog entry in `data/entries.json`.

## Use case

A developer on Apple Silicon asks Laya which department handles a duplicate charge and whether a refund applies. It runs without PyTorch, Transformers or a cloud API.

Decision shape: choice, score, yes/no.

Source: https://github.com/mizorewww/laya-mlx/blob/main/README.md

## Screenshots

![Laya MLX playing Snake: actual decisions at original speed](https://raw.githubusercontent.com/mizorewww/laya-mlx/main/docs/assets/snake-demo.gif)

Source: https://github.com/mizorewww/laya-mlx/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
pip install laya-mlx
```

Source: https://github.com/mizorewww/laya-mlx/blob/main/README.md

## For coding agents

Loads the Laya MLX checkpoint, after which predict takes a state and typed questions.

```python
import laya_mlx as laya

agent = laya.load("aac6fef/laya-mlx")
```

Source: https://github.com/mizorewww/laya-mlx/blob/main/README.md

## Links

- Repository: https://github.com/mizorewww/laya-mlx
- Catalog entry: https://github.com/mizorewww/laya-mlx
- Homepage: https://pypi.org/project/laya-mlx/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
