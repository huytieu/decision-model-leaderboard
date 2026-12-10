# mizchi/jev-test-filter

jev-test-filter · CLI & pipelines · 38 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Score every test against a git diff with Jev, and emit the filter arguments vitest, node:test, Playwright, cargo test and go test already understand.

From the catalog entry in `data/entries.json`.

## Use case

A developer wants to run only the tests a change could break. Jev scores every test against a git diff, and the tool prints filter arguments for the test runner.

Decision shape: score.

Source: https://github.com/mizchi/jev-test-filter/blob/main/README.md

## Screenshots

![mizchi/jev-test-filter GitHub card](https://opengraph.githubassets.com/1/mizchi/jev-test-filter)

Source: https://github.com/mizchi/jev-test-filter

## Quickstart

From the README section "Usage":

```
$ jev-test-filter --base main --exec -- vitest run
$ jev-test-filter --base main --format node --exec -- node --test
$ jev-test-filter --base main --format bun --exec -- bun test
$ jev-test-filter --base main --format playwright --exec -- npx playwright test
vitest run --update
jev-test-filter --verify-snapshots --json
```

Source: https://github.com/mizchi/jev-test-filter/blob/main/README.md

## For coding agents

Runs vitest on the tests selected from the diff against main.

```bash
npx jev-test-filter --base main --exec -- vitest run
```

Source: https://github.com/mizchi/jev-test-filter/blob/main/README.md

## Links

- Repository: https://github.com/mizchi/jev-test-filter
- Catalog entry: https://github.com/mizchi/jev-test-filter
- Fetched: 2026-12-10

[Back to the showcase](README.md)
