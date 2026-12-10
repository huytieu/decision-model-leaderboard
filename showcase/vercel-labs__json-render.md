# vercel-labs/json-render

json-render · Classification & routing · 20,036 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Vercel Labs' UI framework uses Jev in its compose path to pick which components and actions a rendered interface should contain.

From the catalog entry in `data/entries.json`.

## Use case

A developer generates UI from natural language with a catalog of allowed components and actions. Jev can pick which components and actions the interface contains.

Source: https://github.com/vercel-labs/json-render/blob/main/README.md

## Screenshots

![vercel-labs/json-render homepage](media/vercel-labs__json-render.png)

Source: https://json-render.dev

## Quickstart

From the README section "Installation":

```console
$ npm install @json-render/core @json-render/react
```

Source: https://github.com/vercel-labs/json-render/blob/main/README.md

## For coding agents

Streams a spec from a model, constrained by the component catalog prompt.

```typescript
// app/api/generate/route.ts
import { streamText } from "ai";
import { catalog } from "@/lib/catalog";

export async function POST(req: Request) {
  const { prompt } = await req.json();
  const result = streamText({
    model: "anthropic/claude-haiku-4.5",
    system: catalog.prompt(),
    prompt,
  });
  return result.toTextStreamResponse();
}
```

Source: https://github.com/vercel-labs/json-render/blob/main/README.md

## Links

- Repository: https://github.com/vercel-labs/json-render
- Catalog entry: https://github.com/vercel-labs/json-render
- Homepage: https://json-render.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
