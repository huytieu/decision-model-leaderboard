# kunchenguid/firstmate

firstmate · Classification & routing · 9,476 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Firstmate can optionally use Jev to match task briefs to dispatch rules before local policy chooses an Agent configuration.

From the catalog entry in `data/entries.json`.

## Use case

A developer talks to one agent that runs a crew of coding agents in parallel. Jev can match task briefs to dispatch rules before local policy chooses an agent configuration.

Source: https://github.com/kunchenguid/firstmate/blob/main/README.md

## Screenshots

![kunchenguid/firstmate GitHub card](https://opengraph.githubassets.com/1/kunchenguid/firstmate)

Source: https://github.com/kunchenguid/firstmate

## Quickstart

From the README section "Install and launch":

```sh
gh auth login
git clone https://github.com/kunchenguid/firstmate
cd firstmate
claude
grok --trust
pi
# or, when the signed wrapper is installed
FM_PI_HARNESS=pi-signed pi-signed
omp
# or, when starting from inside a Claude Code pane
FM_OMP_HARNESS=omp omp
```

Source: https://github.com/kunchenguid/firstmate/blob/main/README.md

## For coding agents

Shows a chat request that spawns workers and returns a pull request.

```sh
> ahoy! look at my github project xyz, then fix the flaky login test and add dark mode

# firstmate checks its toolchain (asking your consent before installing or upgrading anything),
# clones the project under projects/ and spawns two isolated workers in the active backend.
# Minutes later:

  PR ready for review, captain: https://github.com/you/xyz/pull/42
  (fix flaky login test - risk: low - CI green)

```

Source: https://github.com/kunchenguid/firstmate/blob/main/README.md

## Links

- Repository: https://github.com/kunchenguid/firstmate
- Catalog entry: https://github.com/kunchenguid/firstmate
- Fetched: 2026-12-10

[Back to the showcase](README.md)
