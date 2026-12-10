# qybaihe/mu

mu · Browser & OS action · 629 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> A pi-based coding agent and desktop app that asks Jev `Noul`, `Choice`, such as which chunks of a long tool output enter the context, whether a rule-flagged command was actually asked.

From the catalog entry in `data/entries.json`.

## Use case

A coding agent user lets a small model make yes/no calls, such as whether a rule-flagged command was actually asked for. Jev also picks which chunks of a long tool output enter the context.

Decision shape: yes/no, choice.

Source: https://github.com/qybaihe/mu/blob/main/README.md

## Screenshots

![A real run in the mu desktop app, sped up, in mu’s own repository. The message: mu “- fix the parser” fails with “Unknown option”; a task that starts with “- ” is a message, not an option; the CLI is in packages/coding-agent; find the cause, fix it, add a test, run it, then run npm run check; don’t run mu itself. The judge classifies it as a multi-step task. The model, MiMo-V2.6-Pro in Judge mode, reads the argument parser, finds that any argument starting with a dash was taken for an option and changes it so an argument like “- fix the parser” counts as a message. It adds tests, then runs them and npm run check: the judge lets each command run without asking (tool.approval), and everything passes. The Judge tab on the right lists each verdict with its decision point and latency, ending with Task finished.](https://raw.githubusercontent.com/qybaihe/mu/main/docs/readme/run-light.gif)

![mubench 1.0, main board: overall score on 3,193 requests from real coding sessions on open-source repositories, with 95% intervals. mude 1.0 64.9 (59.1: 72.3); Jev 1.14 63.1 (55.6: 70.5); Jev 1.13 61.5 (53.8: 69.1); d3-nano (original) 32.0 (21.3: 39.0); no decision model: 0.](https://raw.githubusercontent.com/qybaihe/mu/main/docs/images/mubench/composite-en-light.svg)

![mubench 1.0, main board: scores per capability for mude 1.0, Jev 1.14, Jev 1.13, d3-nano (original). Permission approval: 52.6, 53.7, 52.7, 5.9; Malicious-instruction detection: not scored yet; Context compression: 64.6, 76.7, 70.7, −19.1; On-demand loading and reminders: −2.7, 16.8, 25.1, −118.4; Classification and routing: 83.6, 87.5, 85.8, 51.7; Progress and completion: 86.6, 61.6, 61.6, 70.1; Memory and lessons: 58.7, 75.1, 72.2, 40.5; Multi-agent collaboration: 19.8, 4.6, −0.8, 26.0.](https://raw.githubusercontent.com/qybaihe/mu/main/docs/images/mubench/capabilities-en-light.svg)

Source: https://github.com/qybaihe/mu/blob/main/README.md

## Quickstart

From the README section "Quick start":

```bash
npm i -g mu-agent   # Node.js 22.19 or newer
mu setup            # connect a model
mu                  # start a session in the current directory
```

Source: https://github.com/qybaihe/mu/blob/main/README.md

## For coding agents

Installs mu, connects a model and starts a session.

```bash
npm i -g mu-agent   # Node.js 22.19 or newer
mu setup            # connect a model
mu                  # start a session in the current directory
```

Source: https://github.com/qybaihe/mu/blob/main/README.md

## Links

- Repository: https://github.com/qybaihe/mu
- Catalog entry: https://github.com/qybaihe/mu
- Homepage: https://usemu.dev
- Fetched: 2026-12-10

[Back to the showcase](README.md)
