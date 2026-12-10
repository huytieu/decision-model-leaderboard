# y0usaf/pi-jev

pi-jev (y0usaf) · Agent decisions · 170 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Adds a measured tool-call gate to the Pi coding agent so risky calls are checked by Jev before execution.

From the catalog entry in `data/entries.json`.

## Use case

A Pi coding agent user turns on a gate that checks bash, write and edit calls before they run. Jev flags calls that look destructive, exfiltrate data or go beyond the request.

Decision shape: yes/no, score.

Source: https://github.com/y0usaf/pi-jev/blob/main/README.md

## Screenshots

![y0usaf/pi-jev GitHub card](https://opengraph.githubassets.com/1/y0usaf/pi-jev)

Source: https://github.com/y0usaf/pi-jev

## Quickstart

From the README section "Install":

```bash
pi install npm:@y0usaf/pi-jev
pi install git:github.com/y0usaf/pi-jev@v0.3.0
```

Source: https://github.com/y0usaf/pi-jev/blob/main/README.md

## For coding agents

Sends a state and typed questions to Jev and gets answers back for the agent to branch on.

```json
{
  "state": "the tool output, diff, or message to judge",
  "questions": [
    { "id": "relevant", "type": "noul", "instructions": "Is this relevant to the user's question?" },
    { "id": "label", "type": "choice", "instructions": "Which bucket?",
      "options": [{ "name": "bug", "description": "Defect in existing behaviour" }, { "name": "feature" }] },
    { "id": "quality", "type": "score", "instructions": "How thorough is this?",
      "levels": ["Superficial", "Adequate", "Thorough"] }
  ]
}
```

Source: https://github.com/y0usaf/pi-jev/blob/main/README.md

## Links

- Repository: https://github.com/y0usaf/pi-jev
- Catalog entry: https://github.com/y0usaf/pi-jev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
