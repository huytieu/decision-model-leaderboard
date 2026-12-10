# moritzkremb/jev-voice-browser

voice-browser · Browser & OS action · 438 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> One Jev request per partial voice transcript asks nine to eleven typed questions on intent, target, completeness, and code decides whether to act, wait, ask or ignore.

From the catalog entry in `data/entries.json`.

## Use case

A person speaks to control a headed Chromium window. On each partial transcript Jev answers nine to eleven typed questions, and code decides whether to act, wait, ask or ignore.

Decision shape: choice, score.

Source: https://github.com/moritzkremb/jev-voice-browser/blob/main/README.md

## Screenshots

![moritzkremb/jev-voice-browser GitHub card](https://opengraph.githubassets.com/1/moritzkremb/jev-voice-browser)

Source: https://github.com/moritzkremb/jev-voice-browser

## Quickstart

From the README section "Run it":

```bash
git clone https://github.com/moritzkremb/jev-voice-browser.git
cd jev-voice-browser
npm install
npx playwright install chromium
cp .env.example .env          # paste your TypeSafe API key (https://console.typesafe.ai/keys)
./run.sh                      # starts the server on http://localhost:8787
# start your Chrome with a debugging port, then:
./run.sh --cdp http://127.0.0.1:9222
```

Source: https://github.com/moritzkremb/jev-voice-browser/blob/main/README.md

## For coding agents

Sets the API key and starts the voice server.

```bash
cp .env.example .env          # paste your TypeSafe API key (https://console.typesafe.ai/keys)
./run.sh                      # starts the server on http://localhost:8787
```

Source: https://github.com/moritzkremb/jev-voice-browser/blob/main/README.md

## Links

- Repository: https://github.com/moritzkremb/jev-voice-browser
- Catalog entry: https://github.com/moritzkremb/jev-voice-browser
- Fetched: 2026-12-10

[Back to the showcase](README.md)
