# coldteadotai/abide

Abide · Agent decisions · 636 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Reads every edit a coding agent makes and has Jev flag rule violations, with the project reporting that an independent reviewer confirmed 10 of the 39 flagged edits and 11 of the 15 flagged turns.

From the catalog entry in `data/entries.json`.

## Use case

A team keeps rules in AGENTS.md or CLAUDE.md that no linter can check. Jev reads each coding-agent edit and flags rule violations, such as a score of 0.86 for one rule.

Decision shape: score.

Source: https://github.com/coldteadotai/abide/blob/master/README.md

## Screenshots

![Abide, the officer who reads every edit](https://raw.githubusercontent.com/coldteadotai/abide/master/docs/images/abide.png)

Source: https://github.com/coldteadotai/abide/blob/master/README.md

## For coding agents

Logs in and installs Abide hooks into every agent on the machine.

```text
npx @coldtea/abide login    # pick a key type, paste it once
npx @coldtea/abide init     # hooks into every agent on this machine
```

Source: https://github.com/coldteadotai/abide/blob/master/README.md

## Links

- Repository: https://github.com/coldteadotai/abide
- Catalog entry: https://github.com/coldteadotai/abide
- Fetched: 2026-12-10

[Back to the showcase](README.md)
