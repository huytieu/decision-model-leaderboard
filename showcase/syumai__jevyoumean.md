# syumai/jevyoumean

jevyoumean · CLI & pipelines · 16 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Unlike an edit-distance \`Did you mean?\`, \`jym\` matches on intent: it hands Jev the candidate subcommand names plus their help descriptions. \`remove → rm\`, \`list → ps\`.

From the catalog entry in `data/entries.json`.

## Use case

A developer mistypes a subcommand, such as git remove. Jev matches the typed word against the documented subcommands and their help text and suggests git rm.

Decision shape: choice.

Source: https://github.com/syumai/jevyoumean/blob/main/README.md

## Screenshots

![jym correcting npm and git subcommands](https://raw.githubusercontent.com/syumai/jevyoumean/main/demo/readme.gif)

Source: https://github.com/syumai/jevyoumean/blob/main/README.md

## Quickstart

From the README section "Install":

```
$ go install github.com/syumai/jevyoumean/cmd/jym@latest
$ jym -- git switch main
$ jym -- gh pr view 123
$ jym -- kubectl delete pod foo
# mise.toml
[shell_alias]
git = "jym -- git"
gh  = "jym -- gh"
kubectl = "jym -- kubectl"
```

Source: https://github.com/syumai/jevyoumean/blob/main/README.md

## For coding agents

Wraps a CLI command so unknown subcommands get a suggestion.

```console
$ jym -- git switch main
$ jym -- gh pr view 123
$ jym -- kubectl delete pod foo
```

Source: https://github.com/syumai/jevyoumean/blob/main/README.md

## Links

- Repository: https://github.com/syumai/jevyoumean
- Catalog entry: https://github.com/syumai/jevyoumean
- Fetched: 2026-12-10

[Back to the showcase](README.md)
