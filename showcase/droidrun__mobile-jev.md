# droidrun/mobile-jev

mobile-jev · Browser & OS action · 483 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Puts Jev into on-device screen-aware action selection for the Droidrun loop, with a Jev Studio web app streaming live device and decision telemetry.

From the catalog entry in `data/entries.json`.

## Use case

A tester gives one goal, such as turning on dark theme in Android Settings, to an agent on a real Android phone. Jev picks the next screen-aware action.

Source: https://github.com/droidrun/mobile-jev/blob/main/README.md

## Screenshots

![Watch Jev navigate Uber on a live Mobilerun phone](https://raw.githubusercontent.com/droidrun/mobile-jev/main/docs/media/uber-demo.gif)

Source: https://github.com/droidrun/mobile-jev/blob/main/README.md

## Quickstart

From the README section "Run it":

```sh
git clone https://github.com/droidrun/mobile-jev.git
cd mobile-jev
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm devices
pnpm doctor
pnpm dev
```

Source: https://github.com/droidrun/mobile-jev/blob/main/README.md

## For coding agents

Previews the next decision without executing it.

```sh
# Preview the next decision, without executing it:
pnpm agent run "Turn on dark theme in Android Settings."
```

Source: https://github.com/droidrun/mobile-jev/blob/main/README.md

## Links

- Repository: https://github.com/droidrun/mobile-jev
- Catalog entry: https://github.com/droidrun/mobile-jev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
