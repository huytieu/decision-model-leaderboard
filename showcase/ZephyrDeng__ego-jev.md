# ZephyrDeng/ego-jev

ego-jev (ZephyrDeng) · CLI & pipelines · 19 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Jev (TypeSafe System One) inner loop for ego-browser.

From the catalog entry in `data/entries.json`.

## Use case

A user drives multi-step tasks in ego lite, such as filling a form or setting filters. Jev decides each step so the agent does not spend a full LLM turn per click.

Decision shape: choice.

Source: https://github.com/ZephyrDeng/ego-jev/blob/main/README.md

## Screenshots

![ZephyrDeng/ego-jev homepage](media/ZephyrDeng__ego-jev.png)

Source: https://skills.sh/ZephyrDeng/ego-jev

## For coding agents

Runs the Jev loop for a goal on the page.

```js
   const { runJevLoop } = await import(`file://${SKILL_DIR}/scripts/jev-loop.ts`);
   const result = await runJevLoop(page, {
     ...backendOptions,
     goal: userGoal,
     values: providedValues,
     verify: verifyUserGoal,
```

Source: https://github.com/ZephyrDeng/ego-jev/blob/main/README.md

## Links

- Repository: https://github.com/ZephyrDeng/ego-jev
- Catalog entry: https://github.com/ZephyrDeng/ego-jev
- Homepage: https://skills.sh/ZephyrDeng/ego-jev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
