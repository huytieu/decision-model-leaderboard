# rhighs/jev-code

jev-code · CLI & pipelines · 21 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> An experimental coding CLI where Jev selects AST productions for Python or Bash, with a separate command-line decision mode.

From the catalog entry in `data/entries.json`.

## Use case

A developer lets a decision model pick one option at each step. The decide command answers a closed question over piped text, such as whether it is an error.

Decision shape: yes/no, choice, score.

Source: https://github.com/rhighs/jev-code/blob/main/README.md

## Screenshots

![jev-code interactive session](https://raw.githubusercontent.com/rhighs/jev-code/main/docs/media/session.gif)

![jev-code decide examples](https://raw.githubusercontent.com/rhighs/jev-code/main/docs/media/decide.gif)

Source: https://github.com/rhighs/jev-code/blob/main/README.md

## Quickstart

From the README section "Install":

```bash
curl -fsSL https://raw.githubusercontent.com/rhighs/jev-code/main/install.sh | bash
export PATH="$HOME/.local/bin:$PATH"
```

Source: https://github.com/rhighs/jev-code/blob/main/README.md

## For coding agents

Asks a decision question over piped input with fixed choices.

```bash
echo 'ValueError: invalid input' | jev-code decide "Is this an error?" --choices yes,no
jev-code decide --true "this is a bug fix" --lines --threshold 0.6 < commits.txt
jev-code decide --score "explains why, including root cause" < note.md
```

Source: https://github.com/rhighs/jev-code/blob/main/README.md

## Links

- Repository: https://github.com/rhighs/jev-code
- Catalog entry: https://github.com/rhighs/jev-code
- Fetched: 2026-12-10

[Back to the showcase](README.md)
