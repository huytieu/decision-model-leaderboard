# receptron/laya

receptron/laya · Inference engines & runtimes · 1,124 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Run Laya from Node.js / TypeScript via ONNX Runtime; the ~1.7 GB weights download from Hugging Face on first use.

From the catalog entry in `data/entries.json`.

## Use case

A Node.js developer asks Laya which team should handle a refund ticket, how urgent it is and whether the customer may cancel. Each answer comes back with probabilities.

Decision shape: choice, score, yes/no.

Source: https://github.com/receptron/laya/blob/main/README.md

## Screenshots

![receptron/laya GitHub card](https://opengraph.githubassets.com/1/receptron/laya)

Source: https://github.com/receptron/laya

## Quickstart

From the README section "Install":

```sh
npm install @receptron/laya
node -e 'import("@receptron/laya").then((m) => m.ensureBundle())'
```

Source: https://github.com/receptron/laya/blob/main/README.md

## For coding agents

Imports the library and loads the Laya model for later systemOne calls.

```ts
import { Laya } from "@receptron/laya";

const laya = await Laya.load();
```

Source: https://github.com/receptron/laya/blob/main/README.md

## Links

- Repository: https://github.com/receptron/laya
- Catalog entry: https://github.com/receptron/laya
- Homepage: https://www.npmjs.com/package/@receptron/laya
- Fetched: 2026-12-10

[Back to the showcase](README.md)
