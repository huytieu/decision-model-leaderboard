# Nasrallah-AL/jev-cli

jev-cli (Nasrallah-AL) · CLI & pipelines · 22 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> The jevctl command-line tool connects verification, classification and scoring questions to text input and scripts.

From the catalog entry in `data/entries.json`.

## Use case

A script author checks a claim against evidence from the command line. The tool returns a verdict, a confidence and an action for the claim.

Decision shape: yes/no, choice, score.

Source: https://github.com/Nasrallah-AL/jev-cli/blob/main/README.md

## Screenshots

![Nasrallah-AL/jev-cli homepage](media/Nasrallah-AL__jev-cli.png)

Source: https://jevcli.vectorz.app/

## Quickstart

From the README section "Install":

```bash
npm install -g jevctl
jev auth login        # paste your TypeSafe key at the hidden prompt; stored in the OS keychain
jev config            # confirms the key is found and shows the effective settings
```

Source: https://github.com/Nasrallah-AL/jev-cli/blob/main/README.md

## For coding agents

Verifies a claim against a piece of evidence.

```bash
jev verify "Helmets are optional for adults" \
  --evidence "Every rider must wear an approved helmet."
```

Source: https://github.com/Nasrallah-AL/jev-cli/blob/main/README.md

## Links

- Repository: https://github.com/Nasrallah-AL/jev-cli
- Catalog entry: https://github.com/Nasrallah-AL/jev-cli
- Homepage: https://jevcli.vectorz.app/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
