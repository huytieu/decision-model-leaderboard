# EliaAlberti/jev-rules

jev-rules · CLI & pipelines · 67 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> New in 0.5.0: \one line under each prompt\ names the rules Claude was given and Jev's score for each, and the \rules pane\ switches on with one answer: the first time Jev picks a rule.

From the catalog entry in `data/entries.json`.

## Use case

A Claude Code user keeps many standing rules. Jev picks which rules apply to each prompt, and one line under the prompt shows each rule with Jev's score.

Decision shape: score, choice.

Source: https://github.com/EliaAlberti/jev-rules/blob/main/README.md

## Screenshots

![The rules pane beside a Claude Code session: a checkout bug report turns three of fifteen rules green, then an edit to package.json turns the dependency rule green at 0.97.](https://raw.githubusercontent.com/EliaAlberti/jev-rules/main/social/jev-rules-pane.gif)

![The rules pane: payments-need-tests 0.97, test-conventions 0.73 and the checkout map 0.91 flash green](https://raw.githubusercontent.com/EliaAlberti/jev-rules/main/social/stills/pane-picked.png)

![Claude edits package.json and the dependency rule turns green at 0.97](https://raw.githubusercontent.com/EliaAlberti/jev-rules/main/social/stills/pane-edit.png)

Source: https://github.com/EliaAlberti/jev-rules/blob/main/README.md

## Quickstart

From the README section "Install":

```
/plugin marketplace add EliaAlberti/jev-rules
/plugin install jev-rules@jev-rules
claude plugin marketplace update jev-rules
claude plugin update jev-rules@jev-rules
echo "JEV_API_KEY=your-key" > ~/.jev-rules.env
claude --plugin-dir /path/to/jev-rules/plugins/jev-rules
```

Source: https://github.com/EliaAlberti/jev-rules/blob/main/README.md

## For coding agents

Adds the jev-rules plugin from its marketplace.

```text
/plugin marketplace add EliaAlberti/jev-rules
/plugin install jev-rules@jev-rules
```

Source: https://github.com/EliaAlberti/jev-rules/blob/main/README.md

## Links

- Repository: https://github.com/EliaAlberti/jev-rules
- Catalog entry: https://github.com/EliaAlberti/jev-rules
- Fetched: 2026-12-10

[Back to the showcase](README.md)
