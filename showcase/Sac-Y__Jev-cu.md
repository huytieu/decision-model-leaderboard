# Sac-Y/Jev-cu

Jev-cu · Agent decisions · 634 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Drives a GUI through Jev decisions with a `jev-decide` script and ships a P0 case set taken from accessibility-tree snapshots of a calculator, a calendar, and the NetEase home screen.

From the catalog entry in `data/entries.json`.

## Use case

A developer lets Codex Computer Use drive a desktop app, such as switching a calendar to the previous month. Jev picks the element, action, completion state and risk from interface text.

Decision shape: choice.

Source: https://github.com/Sac-Y/Jev-cu/blob/main/README.md

## Screenshots

![Sac-Y/Jev-cu GitHub card](https://opengraph.githubassets.com/1/Sac-Y/Jev-cu)

Source: https://github.com/Sac-Y/Jev-cu

## For coding agents

Runs a dry-run task loop that asks Jev for the next step in the Calendar app.

```js
const repo = "/path/to/Jev-cu"; // 换成实际克隆路径
const { pathToFileURL } = await import("node:url");
const { runTask, createCuaDriver } = await import(pathToFileURL(`${repo}/scripts/loop.mjs`).href);

await runTask({
  driver: createCuaDriver(cua),
  appName: "Calendar",
  goal: "switch the calendar to the previous month", // 英文目标，Jev 英文最准
  dryRun: true,                                       // 确认后改 false
  maxSteps: 5,
});
```

Source: https://github.com/Sac-Y/Jev-cu/blob/main/README.md

## Links

- Repository: https://github.com/Sac-Y/Jev-cu
- Catalog entry: https://github.com/Sac-Y/Jev-cu
- Fetched: 2026-12-10

[Back to the showcase](README.md)
