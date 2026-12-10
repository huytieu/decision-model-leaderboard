# henryklunaris/hey-jev

hey-jev · CLI & pipelines · 127 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Open, quit, hide, minimise or switch to apps, open a new browser tab or a website ("open youtube.com in Brave"), Mac volume up / down / mute / set, Spotify volume, play / pause / next / previous.

From the catalog entry in `data/entries.json`.

## Use case

A Mac user says a command like opening an app or changing volume. Jev makes the decision in one call, and a language model wakes only when Jev says the user asked a question.

Source: https://github.com/henryklunaris/hey-jev/blob/main/README.md

## Screenshots

![henryklunaris/hey-jev GitHub card](https://opengraph.githubassets.com/1/henryklunaris/hey-jev)

Source: https://github.com/henryklunaris/hey-jev

## Quickstart

From the README section "Setup":

```bash
git clone https://github.com/henryklunaris/hey-jev.git
cd hey-jev
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python setup.py py2app -A
open "dist/Hey Jev - Fish Audio.app"
```

Source: https://github.com/henryklunaris/hey-jev/blob/main/README.md

## For coding agents

Runs one text turn without a microphone.

```bash
.venv/bin/python siri.py --text "open spotify and turn it down"   # one turn, no mic
```

Source: https://github.com/henryklunaris/hey-jev/blob/main/README.md

## Links

- Repository: https://github.com/henryklunaris/hey-jev
- Catalog entry: https://github.com/henryklunaris/hey-jev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
