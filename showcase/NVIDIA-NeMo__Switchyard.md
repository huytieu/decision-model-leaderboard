# NVIDIA-NeMo/Switchyard

Switchyard · Classification & routing · 3,867 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> NVIDIA NeMo's traffic router can use Jev as the task judge, choosing between models from candidate descriptions and a probability cutoff rather than a rule table.

From the catalog entry in `data/entries.json`.

## Use case

A gateway author embeds Switchyard to choose which model handles each request. Jev acts as the task judge, using candidate descriptions and a probability cutoff.

Decision shape: choice.

Source: https://github.com/NVIDIA-NeMo/Switchyard/blob/main/README.md

## Screenshots

![Switchyard Components](https://raw.githubusercontent.com/NVIDIA-NeMo/Switchyard/main/docs/assets/switchyard-components.png)

Source: https://github.com/NVIDIA-NeMo/Switchyard/blob/main/README.md

## For coding agents

Shows the step loop where the gateway calls models and the decision model.

```rust
        Step::CallModel(call) => {
            // Send call.request through your LLM client.
            // Give the call future to call.respond(...).await.
        }
        Step::CallDecision(call) => {
            // Send call.request through your decision-model client.
            // Give its typed response future to call.respond(...).await.
        }
```

Source: https://github.com/NVIDIA-NeMo/Switchyard/blob/main/README.md

## Links

- Repository: https://github.com/NVIDIA-NeMo/Switchyard
- Catalog entry: https://github.com/NVIDIA-NeMo/Switchyard
- Fetched: 2026-12-10

[Back to the showcase](README.md)
