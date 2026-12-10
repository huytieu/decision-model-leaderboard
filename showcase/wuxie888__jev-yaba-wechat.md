# wuxie888/jev-yaba-wechat

jev-yaba-wechat · CLI & pipelines · 26 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> This project integrates Jev to provide structured decisions for its workflow.

From the catalog entry in `data/entries.json`.

## Use case

A macOS user reads a WeChat chat in a floating window. Jev judges the other person's intent and the communication risk, and GPT writes the replies.

Source: https://github.com/wuxie888/jev-yaba-wechat/blob/main/README.md

## Screenshots

![wuxie888/jev-yaba-wechat GitHub card](https://opengraph.githubassets.com/1/wuxie888/jev-yaba-wechat)

Source: https://github.com/wuxie888/jev-yaba-wechat

## For coding agents

Sets the keys for GPT reply writing and for Jev judgments.

```sh
# GPT：负责写回复，填你账号可用的模型 ID
export OPENAI_API_KEY="你的GPT_API_Key"
export OPENAI_BASE_URL="https://api.openai.com/v1"
export OPENAI_MODEL="your-gpt-model-id"
export OPENAI_API_FORMAT="responses"

# Jev：负责判断；留空则使用本地模型
export TYPESAFE_API_KEY=""
export TYPESAFE_BASE_URL="https://api.typesafe.ai"
export TYPESAFE_MODEL="jev-latest"
```

Source: https://github.com/wuxie888/jev-yaba-wechat/blob/main/README.md

## Links

- Repository: https://github.com/wuxie888/jev-yaba-wechat
- Catalog entry: https://github.com/wuxie888/jev-yaba-wechat
- Fetched: 2026-12-10

[Back to the showcase](README.md)
