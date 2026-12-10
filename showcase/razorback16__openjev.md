# razorback16/openjev

openjev (razorback16) · Inference engines & runtimes · 816 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Open Jev-compatible System One server on DiffusionGemma 26B-A4B and other backends: `/v1/systemone` plus the OpenAI Decisions API shape, with Docker/vLLM or MLX, and a free hosted route via Codiv.

From the catalog entry in `data/entries.json`.

## Use case

A support engineer sends a customer message to OpenJev. It returns yes/no, choice and score answers with a probability for every option.

Decision shape: yes/no, choice, score.

Source: https://github.com/razorback16/openjev/blob/main/README.md

## Screenshots

![razorback16/openjev homepage](media/razorback16__openjev.png)

Source: https://codiv.ai

## Quickstart

From the README section "Run it":

```bash
git clone https://github.com/razorback16/openjev && cd openjev
cat > .env <<'END'
COMPOSE_PROFILES=decider,diffusiongemma
DECIDER_GPU=0
DIFFUSIONGEMMA_GPU=1
END
docker compose up -d
curl localhost:8080/v1/models
```

Source: https://github.com/razorback16/openjev/blob/main/README.md

## For coding agents

Posts a yes/no billing question to the hosted /v1/systemone endpoint.

```bash
curl https://api.codiv.ai/v1/systemone \
  -H "Authorization: Bearer $TYPESAFE_API_KEY" -H "Content-Type: application/json" \
  -d '{"model": "openjev-latest", "state": "I was charged twice this month.",
       "questions": {"is_billing": {"type": "noul", "instructions": "Is this a billing issue?"}}}'
```

Source: https://github.com/razorback16/openjev/blob/main/README.md

## Links

- Repository: https://github.com/razorback16/openjev
- Catalog entry: https://github.com/razorback16/openjev
- Homepage: https://codiv.ai
- Fetched: 2026-12-10

[Back to the showcase](README.md)
