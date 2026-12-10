# socai-io/jev-social

Jev Social · CLI & pipelines · 245 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Jev selects bounded Instagram, TikTok, and LinkedIn search/read operations, socai executes them in the user's Chrome, and reports cite the captured posts, comments, and video evidence.

From the catalog entry in `data/entries.json`.

## Use case

A researcher asks for handmade art on Instagram, TikTok or LinkedIn. Jev chooses the platform and each next search or read operation, and the report cites the captured posts.

Decision shape: choice.

Source: https://github.com/socai-io/jev-social/blob/main/README.md

## Screenshots

![Earlier routing-only demo](https://raw.githubusercontent.com/socai-io/jev-social/main/docs/jev-social.gif)

![Instagram](https://raw.githubusercontent.com/socai-io/jev-social/main/docs/platforms/instagram.png)

![TikTok](https://raw.githubusercontent.com/socai-io/jev-social/main/docs/platforms/tiktok.png)

Source: https://github.com/socai-io/jev-social/blob/main/README.md

## Quickstart

From the README section "Run it":

```bash
npx github:socai-io/jev-social#v0.1.13 onboard
npx github:socai-io/jev-social#v0.1.13
gh skill install socai-io/jev-social jev-social@v0.1.13 --agent codex --scope user
npx skills add https://github.com/socai-io/jev-social/tree/v0.1.13/skills/jev-social --skill jev-social
npx skills add https://github.com/socai-io/jev-social/tree/v0.1.13/skills/jev-social --agent opencode
npx skills add https://github.com/socai-io/jev-social/tree/5b8fcf3fa99bb01924d77598d54085eb8841162b/skills/jev-social --skill jev-social --agent openclaw --copy
```

Source: https://github.com/socai-io/jev-social/blob/main/README.md

## For coding agents

Runs the onboarding step, then starts the tool.

```bash
npx github:socai-io/jev-social#v0.1.13 onboard
npx github:socai-io/jev-social#v0.1.13
```

Source: https://github.com/socai-io/jev-social/blob/main/README.md

## Links

- Repository: https://github.com/socai-io/jev-social
- Catalog entry: https://github.com/socai-io/jev-social
- Homepage: https://socai-io.github.io/jev-social/
- Fetched: 2026-12-10

[Back to the showcase](README.md)
