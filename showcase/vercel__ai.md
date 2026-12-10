# vercel/ai

Vercel AI SDK SubQ provider · SDKs & integrations · 28,479 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> @ai-sdk/subquadratic supports SubQ Savant chat models and SubQ Snap decision models through the SubQ Decisions API.

From the catalog entry in `data/entries.json`.

## Use case

A developer calls SubQ Savant chat models or SubQ Snap decision models through the AI SDK. The provider uses the SubQ Chat Completions and Decisions APIs.

Source: https://github.com/vercel/ai/blob/main/packages/subquadratic/README.md

## Screenshots

![vercel/ai homepage](media/vercel__ai.png)

Source: https://ai-sdk.dev

## Quickstart

From the README section "Setup":

```
npm i ai @ai-sdk/subquadratic
import { subquadratic } from '@ai-sdk/subquadratic';
import { generateText } from 'ai';

// Set SUBQUADRATIC_API_KEY in your environment.
const { text } = await generateText({
  model: subquadratic('subq-savant-1.4'),
  prompt: 'Write a vegetarian lasagna recipe for 4 people.',
});
```

Source: https://github.com/vercel/ai/blob/main/packages/subquadratic/README.md

## For coding agents

Calls a SubQ model through the AI SDK.

```ts
import { subquadratic } from '@ai-sdk/subquadratic';
import { generateText } from 'ai';

// Set SUBQUADRATIC_API_KEY in your environment.
const { text } = await generateText({
  model: subquadratic('subq-savant-1.4'),
  prompt: 'Write a vegetarian lasagna recipe for 4 people.',
});
```

Source: https://github.com/vercel/ai/blob/main/packages/subquadratic/README.md

## Links

- Repository: https://github.com/vercel/ai
- Catalog entry: https://github.com/vercel/ai/tree/main/packages/subquadratic
- Homepage: https://ai-sdk.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
