# tamaratran/fast-jev-compaction

fast-jev-compaction · Scoring & ranking · 8,067 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Claude Code plugin that replaces the compaction summary with Jev decisions, scoring every tool call and result for whether it is still needed instead of summarizing the session.

From the catalog entry in `data/entries.json`.

## Use case

A Claude Code user wants long sessions to stay within context without lossy summaries. Jev answers yes or no on whether each tool call and each result is still needed.

Decision shape: yes/no.

Source: https://github.com/tamaratran/fast-jev-compaction/blob/main/README.md

## Screenshots

![tamaratran/fast-jev-compaction GitHub card](https://opengraph.githubassets.com/1/tamaratran/fast-jev-compaction)

Source: https://github.com/tamaratran/fast-jev-compaction

## Quickstart

From the README section "Install and usage":

```sh
npm install fast-jev-compaction
export TYPESAFE_API_KEY=...
```

Source: https://github.com/tamaratran/fast-jev-compaction/blob/main/README.md

## For coding agents

Compacts a transcript by dropping tool calls and results that Jev marks as no longer needed.

```ts
import { compactMessages, reductionRatio, type Message } from 'fast-jev-compaction';

const transcript: Message[] = [
  { role: 'user', text: 'Fix the failing test. Never edit src/generated.', toolUses: [] },
  {
    role: 'assistant',
    text: '',
    toolUses: [{ tool_use_id: 'toolu_1', tool: 'Read', input: { file_path: 'src/a.ts' } }],
  },
  { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'toolu_1', text: '…file…' }] },
  // …
];

const result = await compactMessages(transcript, { preserveRecentMessages: 4 });
console.log(result.messages, result.decisions, result.stats);
```

Source: https://github.com/tamaratran/fast-jev-compaction/blob/main/README.md

## Links

- Repository: https://github.com/tamaratran/fast-jev-compaction
- Catalog entry: https://github.com/tamaratran/fast-jev-compaction
- Fetched: 2026-12-10

[Back to the showcase](README.md)
